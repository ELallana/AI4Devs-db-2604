import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { scheduleInterview, updateInterviewResult, canScheduleInterview } from './interviewService';
import { validateScore } from '../validator';

const prisma = new PrismaClient();

describe('Interview Service - Critical Paths', () => {
    let testCompany: any;
    let testCandidate: any;
    let testPosition: any;
    let testApplication: any;
    let testInterviewStep: any;
    let testEmployee: any;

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
        await prisma.interviewType.deleteMany({});
        await prisma.candidate.deleteMany({});
        await prisma.company.deleteMany({});

        // Create test data
        testCompany = await prisma.company.create({
            data: { name: 'Test Company' }
        });

        testEmployee = await prisma.employee.create({
            data: {
                companyId: testCompany.id,
                name: 'Interviewer',
                email: 'interviewer@test.com',
                role: 'INTERVIEWER',
                isActive: true
            }
        });

        testCandidate = await prisma.candidate.create({
            data: {
                firstName: 'John',
                lastName: 'Doe',
                email: 'john.doe@test.com'
            }
        });

        const interviewType = await prisma.interviewType.create({
            data: {
                name: 'Technical Interview',
                description: 'Technical assessment'
            }
        });

        const flow = await prisma.interviewFlow.create({
            data: { description: 'Standard Flow' }
        });

        testInterviewStep = await prisma.interviewStep.create({
            data: {
                interviewFlowId: flow.id,
                interviewTypeId: interviewType.id,
                name: 'Technical Round',
                orderIndex: 1
            }
        });

        testPosition = await prisma.position.create({
            data: {
                companyId: testCompany.id,
                interviewFlowId: flow.id,
                title: 'Software Engineer',
                status: 'OPEN'
            }
        });

        testApplication = await prisma.application.create({
            data: {
                positionId: testPosition.id,
                candidateId: testCandidate.id,
                status: 'INTERVIEWING'
            }
        });
    });

    describe('validateScore', () => {
        it('should accept valid scores (0-100)', () => {
            expect(() => validateScore(0)).not.toThrow();
            expect(() => validateScore(50)).not.toThrow();
            expect(() => validateScore(100)).not.toThrow();
        });

        it('should accept null and undefined', () => {
            expect(() => validateScore(null)).not.toThrow();
            expect(() => validateScore(undefined)).not.toThrow();
        });

        it('should reject negative scores', () => {
            expect(() => validateScore(-1))
                .toThrow('must be between 0 and 100');
        });

        it('should reject scores > 100', () => {
            expect(() => validateScore(101))
                .toThrow('must be between 0 and 100');
        });
    });

    describe('canScheduleInterview', () => {
        it('should allow scheduling for INTERVIEWING status', () => {
            const result = canScheduleInterview('INTERVIEWING');
            expect(result).toBe(true);
        });

        it('should prevent scheduling for non-INTERVIEWING statuses', () => {
            const statuses = ['PENDING', 'REVIEWING', 'OFFER_EXTENDED', 'ACCEPTED', 'REJECTED'];
            
            statuses.forEach(status => {
                const result = canScheduleInterview(status);
                expect(result).toBe(false);
            });
        });
    });

    describe('scheduleInterview', () => {
        it('should schedule interview for INTERVIEWING application', async () => {
            const interviewDate = new Date();
            interviewDate.setDate(interviewDate.getDate() + 1);

            const interview = await scheduleInterview({
                applicationId: testApplication.id,
                interviewStepId: testInterviewStep.id,
                employeeId: testEmployee.id,
                interviewDate
            });

            expect(interview).toBeDefined();
            expect(interview.result).toBe('PENDING');
            expect(interview.applicationId).toBe(testApplication.id);
        });

        it('should prevent scheduling for non-INTERVIEWING application', async () => {
            // Change application status
            await prisma.application.update({
                where: { id: testApplication.id },
                data: { status: 'PENDING' }
            });

            await expect(scheduleInterview({
                applicationId: testApplication.id,
                interviewStepId: testInterviewStep.id,
                interviewDate: new Date()
            }))
                .rejects
                .toThrow('INTERVIEWING status');
        });

        it('should validate interview date against application date', async () => {
            const pastDate = new Date();
            pastDate.setFullYear(pastDate.getFullYear() - 1);

            await expect(scheduleInterview({
                applicationId: testApplication.id,
                interviewStepId: testInterviewStep.id,
                interviewDate: pastDate
            }))
                .rejects
                .toThrow('cannot be before application date');
        });
    });

    describe('updateInterviewResult', () => {
        it('should update result with valid score', async () => {
            const interview = await scheduleInterview({
                applicationId: testApplication.id,
                interviewStepId: testInterviewStep.id,
                interviewDate: new Date()
            });

            const updated = await updateInterviewResult(
                interview.id!,
                'PASSED',
                85,
                'Excellent performance'
            );

            expect(updated.result).toBe('PASSED');
            expect(updated.score).toBe(85);
            expect(updated.notes).toBe('Excellent performance');
        });

        it('should reject invalid score', async () => {
            const interview = await scheduleInterview({
                applicationId: testApplication.id,
                interviewStepId: testInterviewStep.id,
                interviewDate: new Date()
            });

            await expect(updateInterviewResult(
                interview.id!,
                'PASSED',
                150
            ))
                .rejects
                .toThrow('between 0 and 100');
        });

        it('should allow null score', async () => {
            const interview = await scheduleInterview({
                applicationId: testApplication.id,
                interviewStepId: testInterviewStep.id,
                interviewDate: new Date()
            });

            const updated = await updateInterviewResult(
                interview.id!,
                'NO_SHOW',
                null
            );

            expect(updated.result).toBe('NO_SHOW');
            expect(updated.score).toBeNull();
        });
    });
});
