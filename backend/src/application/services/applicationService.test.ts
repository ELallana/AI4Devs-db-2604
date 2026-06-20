import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { PrismaClient, ApplicationStatus } from '@prisma/client';
import { 
    createApplication, 
    updateApplicationStatus, 
    validateStatusTransition 
} from './applicationService';

const prisma = new PrismaClient();

describe('Application Service - Critical Paths', () => {
    let testCompany: any;
    let testCandidate: any;
    let testPosition: any;
    let testFlow: any;

    beforeAll(async () => {
        await prisma.$connect();
    });

    afterAll(async () => {
        await prisma.$disconnect();
    });

    beforeEach(async () => {
        // Clean up test data
        await prisma.interview.deleteMany({});
        await prisma.application.deleteMany({});
        await prisma.position.deleteMany({});
        await prisma.employee.deleteMany({});
        await prisma.interviewStep.deleteMany({});
        await prisma.interviewFlow.deleteMany({});
        await prisma.candidate.deleteMany({});
        await prisma.company.deleteMany({});

        // Create test data
        testCompany = await prisma.company.create({
            data: { name: 'Test Company' }
        });

        testCandidate = await prisma.candidate.create({
            data: {
                firstName: 'John',
                lastName: 'Doe',
                email: 'john.doe@test.com'
            }
        });

        testFlow = await prisma.interviewFlow.create({
            data: { description: 'Standard Flow' }
        });

        testPosition = await prisma.position.create({
            data: {
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Software Engineer',
                status: 'OPEN'
            }
        });
    });

    describe('createApplication', () => {
        it('should create application for OPEN position', async () => {
            const application = await createApplication({
                positionId: testPosition.id,
                candidateId: testCandidate.id
            });

            expect(application).toBeDefined();
            expect(application.status).toBe('PENDING');
            expect(application.positionId).toBe(testPosition.id);
            expect(application.candidateId).toBe(testCandidate.id);
        });

        it('should prevent application to non-OPEN position', async () => {
            // Close the position
            await prisma.position.update({
                where: { id: testPosition.id },
                data: { status: 'CLOSED' }
            });

            await expect(createApplication({
                positionId: testPosition.id,
                candidateId: testCandidate.id
            }))
                .rejects
                .toThrow('not open');
        });

        it('should prevent application to non-existent position', async () => {
            await expect(createApplication({
                positionId: 99999,
                candidateId: testCandidate.id
            }))
                .rejects
                .toThrow('not found');
        });
    });

    describe('validateStatusTransition', () => {
        it('should allow valid status transitions', () => {
            const validTransitions = [
                { from: 'PENDING', to: 'REVIEWING' },
                { from: 'PENDING', to: 'REJECTED' },
                { from: 'REVIEWING', to: 'INTERVIEWING' },
                { from: 'INTERVIEWING', to: 'OFFER_EXTENDED' },
                { from: 'OFFER_EXTENDED', to: 'ACCEPTED' }
            ];

            validTransitions.forEach(({ from, to }) => {
                const result = validateStatusTransition(
                    from as ApplicationStatus, 
                    to as ApplicationStatus
                );
                expect(result).toBe(true);
            });
        });

        it('should reject invalid status transitions', () => {
            const invalidTransitions = [
                { from: 'PENDING', to: 'OFFER_EXTENDED' },
                { from: 'REVIEWING', to: 'ACCEPTED' },
                { from: 'ACCEPTED', to: 'PENDING' },
                { from: 'REJECTED', to: 'REVIEWING' }
            ];

            invalidTransitions.forEach(({ from, to }) => {
                const result = validateStatusTransition(
                    from as ApplicationStatus, 
                    to as ApplicationStatus
                );
                expect(result).toBe(false);
            });
        });

        it('should allow same status (idempotent)', () => {
            const result = validateStatusTransition('PENDING', 'PENDING');
            expect(result).toBe(true);
        });
    });

    describe('updateApplicationStatus', () => {
        it('should update status when transition is valid', async () => {
            const application = await createApplication({
                positionId: testPosition.id,
                candidateId: testCandidate.id
            });

            const updated = await updateApplicationStatus(
                application.id!,
                'REVIEWING',
                'Moving to review stage'
            );

            expect(updated.status).toBe('REVIEWING');
            expect(updated.notes).toBe('Moving to review stage');
        });

        it('should reject invalid status transition', async () => {
            const application = await createApplication({
                positionId: testPosition.id,
                candidateId: testCandidate.id
            });

            // Try to jump from PENDING to OFFER_EXTENDED (invalid)
            await expect(updateApplicationStatus(
                application.id!,
                'OFFER_EXTENDED'
            ))
                .rejects
                .toThrow('Invalid status transition');
        });

        it('should prevent updates from terminal states', async () => {
            const application = await createApplication({
                positionId: testPosition.id,
                candidateId: testCandidate.id
            });

            // Move to terminal state
            await updateApplicationStatus(application.id!, 'REJECTED');

            // Try to change from terminal state
            await expect(updateApplicationStatus(
                application.id!,
                'REVIEWING'
            ))
                .rejects
                .toThrow();
        });
    });
});
