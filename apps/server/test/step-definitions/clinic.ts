import {randomUUID} from 'crypto';
import {Given} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';
import {resolveReferences} from '../support/parser';

// ---------------------------------------------------------------------------
// Given — clinic + member creation helpers
// ---------------------------------------------------------------------------

/**
 * Creates a clinic. Stores the new clinic ID as `${ref:id:clinic:<key>}` so
 * subsequent steps can reference it (e.g. when adding members or pacientes).
 *
 * Example:
 *   Given a clinic "primary" exists
 */
Given('a clinic {string} exists', async function (this: Context, key: string) {
    const response = await this.agent.post('/api/v1/clinics').send({
        name: `Clínica ${key}`,
        accountType: 'CLINIC',
    });

    chai.expect(response.status, `Clinic creation failed for "${key}": ${JSON.stringify(response.body)}`).to.equal(201);

    this.setVariableId('clinic', key, response.body.id as string);
});

/**
 * Creates a clinic member that links a previously-created user to a
 * previously-created clinic.
 *
 * Example:
 *   Given a clinic member "dr_house" with role "PROFESSIONAL" in clinic "primary"
 */
Given(
    'a clinic member {string} with role {string} in clinic {string}',
    async function (this: Context, memberKey: string, role: string, clinicKey: string) {
        const userId = this.getVariableId('user', memberKey);
        const resolvedClinic = resolveReferences(this, clinicKey);
        // clinicKey may be a plain key ("dr_house") or an already-resolved UUID
        const clinicId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resolvedClinic)
            ? resolvedClinic
            : this.getVariableId('clinic', resolvedClinic);

        const response = await this.agent.post('/api/v1/clinic-members').send({
            clinicId,
            userId,
            roles: [role],
            displayName: memberKey,
            // Accepts any extra-seat charge so this generic helper keeps working once a
            // clinic has more professionals than the base (license-less) system includes.
            acceptExtraCharge: true,
        });

        chai.expect(
            response.status,
            `ClinicMember creation failed for "${memberKey}": ${JSON.stringify(response.body)}`
        ).to.equal(201);

        this.setVariableId('clinicMember', memberKey, response.body.id as string);
    }
);

/**
 * Grants an additional role to an existing clinic member without replacing the roles
 * they already have — useful for admin/owner-only endpoints tested against an actor
 * otherwise set up as PROFESSIONAL only (e.g. by "a professional X exists with specialty Y").
 *
 * Example:
 *   Given the clinic member "dr_house" also has the role "OWNER"
 */
Given(
    'the clinic member {string} also has the role {string}',
    async function (this: Context, memberKey: string, role: string) {
        const memberId = this.getVariableId('clinicMember', memberKey);
        const member = await this.prisma.clinicMember.findUniqueOrThrow({where: {id: memberId}});
        const newRole = role as (typeof member.roles)[number];

        if (!member.roles.includes(newRole)) {
            await this.prisma.clinicMember.update({
                where: {id: memberId},
                data: {roles: {set: [...member.roles, newRole]}},
            });
        }
    }
);

/**
 * Backwards-compatible step: keeps "a professional X exists with specialty Y"
 * working but now creates a Clinic + ClinicMember(role=PROFESSIONAL) +
 * Professional in one go. The professional ID continues to be stored as
 * `${ref:id:professional:<key>}` for legacy features.
 */
Given(
    'a professional {string} exists with specialty {string}',
    async function (this: Context, key: string, specialty: string) {
        const userId = this.getVariableId('user', key);

        // 1. Clinic for this professional (auto-created personal clinic)
        const clinicResp = await this.agent.post('/api/v1/clinics').send({
            name: `Clínica de ${key}`,
            accountType: 'CLINIC',
        });

        chai.expect(clinicResp.status, JSON.stringify(clinicResp.body)).to.equal(201);
        const clinicId = clinicResp.body.id as string;

        this.setVariableId('clinic', key, clinicId);

        // 2. ClinicMember with role PROFESSIONAL
        const memberResp = await this.agent.post('/api/v1/clinic-members').send({
            clinicId,
            userId,
            roles: ['PROFESSIONAL'],
            displayName: key,
        });

        chai.expect(memberResp.status, JSON.stringify(memberResp.body)).to.equal(201);
        const clinicMemberId = memberResp.body.id as string;

        this.setVariableId('clinicMember', key, clinicMemberId);

        // 3. Professional record
        const profResp = await this.agent.post(`/api/v1/professionals/${clinicMemberId}`).send({
            specialty,
            registrationNumber: `CRM-${Math.floor(Math.random() * 100_000)}`,
        });

        chai.expect(profResp.status, JSON.stringify(profResp.body)).to.equal(201);
        this.setVariableId('professional', key, profResp.body.id as string);

        // 4. Subscription — auto-create a STARTER plan so subscription-guarded
        //    endpoints (usage, billing-report, imported-document approve) work
        //    without needing a full payment flow.
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const subscriptionId = randomUUID();

        await this.prisma.professionalSubscription.upsert({
            where: {memberId: clinicMemberId},
            create: {
                id: subscriptionId,
                clinicId,
                memberId: clinicMemberId,
                planCode: 'STARTER',
                status: 'ACTIVE',
                currentPeriodStart: new Date(year, month - 1, 1),
                currentPeriodEnd: new Date(year, month, 0, 23, 59, 59, 999),
                createdAt: now,
                updatedAt: now,
            },
            update: {},
        });

        await this.prisma.usageRecord.upsert({
            where: {
                usage_record_member_period_unique: {
                    memberId: clinicMemberId,
                    periodYear: year,
                    periodMonth: month,
                },
            },
            create: {
                id: randomUUID(),
                clinicId,
                memberId: clinicMemberId,
                subscriptionId,
                periodYear: year,
                periodMonth: month,
                planCodeSnapshot: 'STARTER',
                docsUploaded: 0,
                chatMessages: 0,
                clinicalImages: 0,
                storageHotGbUsed: 0,
                createdAt: now,
                updatedAt: now,
            },
            update: {},
        });
    }
);

/**
 * Turns an existing clinic into a solo account (autônomo), without reception.
 *
 * Example:
 *   Given the clinic "dr_house" is a solo account
 */
Given('the clinic {string} is a solo account', async function (this: Context, key: string) {
    await this.prisma.clinic.update({
        where: {id: this.getVariableId('clinic', key)},
        data: {accountType: 'SOLO', receptionEnabled: false, cashierEnabled: false},
    });
});
