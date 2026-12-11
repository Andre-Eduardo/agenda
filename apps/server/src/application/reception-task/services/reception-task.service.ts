import {Injectable} from '@nestjs/common';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {type ListReceptionTasksDto, ReceptionTaskDto, ReceptionTaskListDto} from '@application/reception-task/dtos';
import {ReceptionTaskGenerator} from '@application/reception-task/services/reception-task-generator.service';
import type {Actor} from '@domain/@shared/actor';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {type ReceptionTask, type ReceptionTaskId, ReceptionTaskKind} from '@domain/reception-task/entities';
import {ReceptionTaskRepository, type ReceptionTaskView} from '@domain/reception-task/reception-task.repository';

/**
 * Caixa de pendências da recepção (F05). A recepção vê as tarefas das agendas que opera
 * (mesmo escopo da fila de atendimento). Antes de listar as abertas, fecha as que o fluxo
 * normal já resolveu: cobrança quitada e retorno já agendado.
 */
@Injectable()
export class ReceptionTaskService {
    constructor(
        private readonly tasks: ReceptionTaskRepository,
        private readonly appointments: AppointmentRepository,
        private readonly members: ClinicMemberRepository,
        private readonly generator: ReceptionTaskGenerator,
        private readonly scope: AttendanceScope
    ) {}

    async list(actor: Actor, {status, dueUntil, limit}: ListReceptionTasksDto): Promise<ReceptionTaskListDto> {
        const attendedByMemberIds = await this.scope.operableAgendas(actor);

        if (attendedByMemberIds !== null && attendedByMemberIds.length === 0) return new ReceptionTaskListDto([]);

        const views = await this.tasks.list(actor.clinicId, {
            status,
            attendedByMemberIds,
            dueUntil: dueUntil ?? null,
            limit,
        });
        const visible = status === 'open' ? await this.withoutResolvedByFlow(actor, views) : views;

        return new ReceptionTaskListDto(await this.toDtos(actor, visible));
    }

    async complete(actor: Actor, id: ReceptionTaskId): Promise<ReceptionTaskDto> {
        const view = await this.requireOperable(actor, id);

        view.task.complete(actor.clinicMemberId);
        await this.tasks.save(view.task);

        return (await this.toDtos(actor, [view]))[0];
    }

    async cancel(actor: Actor, id: ReceptionTaskId): Promise<ReceptionTaskDto> {
        const view = await this.requireOperable(actor, id);

        view.task.cancel(actor.clinicMemberId);
        await this.tasks.save(view.task);

        return (await this.toDtos(actor, [view]))[0];
    }

    private async requireOperable(actor: Actor, id: ReceptionTaskId): Promise<ReceptionTaskView> {
        const view = await this.tasks.findView(actor.clinicId, id);

        if (view === null) throw new ResourceNotFoundException('Reception task not found.', id.toString());

        if (view.task.attendedByMemberId !== null) {
            await this.scope.assertCanOperate(actor, view.task.attendedByMemberId);
        }

        return view;
    }

    /** Fecha (AUTO_DONE) as tarefas que o fluxo normal já resolveu e devolve só as que seguem abertas. */
    private async withoutResolvedByFlow(actor: Actor, views: ReceptionTaskView[]): Promise<ReceptionTaskView[]> {
        const open: ReceptionTaskView[] = [];

        for (const view of views) {
            if (await this.resolvedByFlow(actor, view)) {
                view.task.autoComplete();
                await this.tasks.save(view.task);
            } else {
                open.push(view);
            }
        }

        return open;
    }

    private async resolvedByFlow(actor: Actor, {task, appointmentStartAt}: ReceptionTaskView): Promise<boolean> {
        if (task.kind === ReceptionTaskKind.SCHEDULE_RETURN) {
            return this.tasks.hasReturnBooked(
                actor.clinicId,
                task,
                task.createdAt,
                appointmentStartAt ?? task.createdAt
            );
        }

        if (task.kind === ReceptionTaskKind.COLLECT_PAYMENT && task.appointmentId !== null) {
            const appointment = await this.appointments.findById(task.appointmentId);

            if (appointment === null) return false;

            return (await this.generator.billing(appointment)).pendingCents <= 0;
        }

        return false;
    }

    private async toDtos(actor: Actor, views: ReceptionTaskView[]): Promise<ReceptionTaskDto[]> {
        const memberIds = new Map<string, ClinicMemberId>();

        for (const {task} of views) {
            if (task.attendedByMemberId !== null)
                memberIds.set(task.attendedByMemberId.toString(), task.attendedByMemberId);
        }

        const names = await this.members.findDisplayNamesByIds(actor.clinicId, [...memberIds.values()]);

        return views.map((view) => new ReceptionTaskDto(view, attendedByName(view.task, names)));
    }
}

function attendedByName(task: ReceptionTask, names: Map<string, string>): string | null {
    return task.attendedByMemberId === null ? null : (names.get(task.attendedByMemberId.toString()) ?? null);
}
