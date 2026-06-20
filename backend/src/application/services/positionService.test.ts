import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { createPosition, canDeletePosition, softDeletePosition } from './positionService';
import { validateSalaryRange } from '../validator';

const prisma = new PrismaClient();

describe('Position Service - Critical Paths', () => {
    let testCompany: any;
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

        testFlow = await prisma.interviewFlow.create({
            data: { description: 'Standard Flow' }
        });
    });

    describe('validateSalaryRange', () => {
        it('should accept valid salary range', () => {
            expect(() => validateSalaryRange(50000, 100000)).not.toThrow();
        });

        it('should reject min > max', () => {
            expect(() => validateSalaryRange(100000, 50000))
                .toThrow('minimum cannot be greater than maximum');
        });

        it('should reject negative salaries', () => {
            expect(() => validateSalaryRange(-1000, 50000))
                .toThrow('must be positive');
        });

        it('should accept same min and max', () => {
            expect(() => validateSalaryRange(50000, 50000)).not.toThrow();
        });
    });

    describe('createPosition', () => {
        it('should create position with valid data', async () => {
            const position = await createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Software Engineer',
                salaryMin: 50000,
                salaryMax: 100000,
                status: 'DRAFT'
            });

            expect(position).toBeDefined();
            expect(position.title).toBe('Software Engineer');
            expect(position.status).toBe('DRAFT');
        });

        it('should reject position with invalid salary range', async () => {
            await expect(createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Software Engineer',
                salaryMin: 100000,
                salaryMax: 50000
            }))
                .rejects
                .toThrow();
        });

        it('should reject position without title', async () => {
            await expect(createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: ''
            }))
                .rejects
                .toThrow('title is required');
        });
    });

    describe('canDeletePosition', () => {
        it('should allow deletion when no applications exist', async () => {
            const position = await createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Test Position'
            });

            const canDelete = await canDeletePosition(position.id!);
            expect(canDelete).toBe(true);
        });

        it('should allow deletion when all applications are closed', async () => {
            const position = await createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Test Position'
            });

            const candidate = await prisma.candidate.create({
                data: {
                    firstName: 'John',
                    lastName: 'Doe',
                    email: 'john@test.com'
                }
            });

            // Create closed application
            await prisma.application.create({
                data: {
                    positionId: position.id!,
                    candidateId: candidate.id,
                    status: 'REJECTED'
                }
            });

            const canDelete = await canDeletePosition(position.id!);
            expect(canDelete).toBe(true);
        });

        it('should prevent deletion when open applications exist', async () => {
            const position = await createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Test Position'
            });

            const candidate = await prisma.candidate.create({
                data: {
                    firstName: 'Jane',
                    lastName: 'Doe',
                    email: 'jane@test.com'
                }
            });

            // Create open application
            await prisma.application.create({
                data: {
                    positionId: position.id!,
                    candidateId: candidate.id,
                    status: 'INTERVIEWING'
                }
            });

            const canDelete = await canDeletePosition(position.id!);
            expect(canDelete).toBe(false);
        });
    });

    describe('softDeletePosition', () => {
        it('should soft delete position when allowed', async () => {
            const position = await createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Delete Me'
            });

            await softDeletePosition(position.id!);

            const deleted = await prisma.position.findUnique({
                where: { id: position.id! }
            });

            expect(deleted?.deletedAt).toBeDefined();
        });

        it('should prevent soft delete when open applications exist', async () => {
            const position = await createPosition({
                companyId: testCompany.id,
                interviewFlowId: testFlow.id,
                title: 'Cannot Delete'
            });

            const candidate = await prisma.candidate.create({
                data: {
                    firstName: 'Test',
                    lastName: 'User',
                    email: 'test@test.com'
                }
            });

            await prisma.application.create({
                data: {
                    positionId: position.id!,
                    candidateId: candidate.id,
                    status: 'PENDING'
                }
            });

            await expect(softDeletePosition(position.id!))
                .rejects
                .toThrow('non-closed applications');
        });
    });
});
