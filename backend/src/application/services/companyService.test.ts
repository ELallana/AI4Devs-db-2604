import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { createCompany, canDeleteCompany, softDeleteCompany } from './companyService';

const prisma = new PrismaClient();

describe('Company Service - Critical Paths', () => {
    beforeAll(async () => {
        // Ensure database connection
        await prisma.$connect();
    });

    afterAll(async () => {
        // Cleanup and disconnect
        await prisma.$disconnect();
    });

    beforeEach(async () => {
        // Clean up test data before each test
        await prisma.interview.deleteMany({});
        await prisma.application.deleteMany({});
        await prisma.position.deleteMany({});
        await prisma.employee.deleteMany({});
        await prisma.company.deleteMany({});
    });

    describe('createCompany', () => {
        it('should create a company successfully', async () => {
            const company = await createCompany({ name: 'Test Corp' });
            
            expect(company).toBeDefined();
            expect(company.name).toBe('Test Corp');
            expect(company.id).toBeDefined();
        });

        it('should prevent duplicate company names', async () => {
            await createCompany({ name: 'Unique Corp' });
            
            await expect(createCompany({ name: 'Unique Corp' }))
                .rejects
                .toThrow();
        });

        it('should reject empty company name', async () => {
            await expect(createCompany({ name: '' }))
                .rejects
                .toThrow('Invalid name');
        });

        it('should reject company name exceeding 255 characters', async () => {
            const longName = 'A'.repeat(256);
            
            await expect(createCompany({ name: longName }))
                .rejects
                .toThrow('Invalid name');
        });
    });

    describe('canDeleteCompany', () => {
        it('should allow deletion of company with no employees or positions', async () => {
            const company = await createCompany({ name: 'Empty Company' });
            const canDelete = await canDeleteCompany(company.id!);
            
            expect(canDelete).toBe(true);
        });

        it('should prevent deletion of company with active employees', async () => {
            const company = await createCompany({ name: 'Company With Employees' });
            
            // Add an employee
            await prisma.employee.create({
                data: {
                    companyId: company.id!,
                    name: 'John Doe',
                    email: 'john@example.com',
                    role: 'RECRUITER'
                }
            });
            
            const canDelete = await canDeleteCompany(company.id!);
            expect(canDelete).toBe(false);
        });

        it('should prevent deletion of company with active positions', async () => {
            const company = await createCompany({ name: 'Company With Positions' });
            
            // Create interview flow first
            const flow = await prisma.interviewFlow.create({
                data: { description: 'Test Flow' }
            });
            
            // Add a position
            await prisma.position.create({
                data: {
                    companyId: company.id!,
                    interviewFlowId: flow.id,
                    title: 'Software Engineer',
                    status: 'OPEN'
                }
            });
            
            const canDelete = await canDeleteCompany(company.id!);
            expect(canDelete).toBe(false);
        });
    });

    describe('softDeleteCompany', () => {
        it('should soft delete company successfully when no dependencies', async () => {
            const company = await createCompany({ name: 'Delete Me' });
            
            await softDeleteCompany(company.id!);
            
            // Verify soft delete
            const deleted = await prisma.company.findUnique({
                where: { id: company.id! }
            });
            
            expect(deleted?.deletedAt).toBeDefined();
        });

        it('should prevent soft delete of company with dependencies', async () => {
            const company = await createCompany({ name: 'Company With Deps' });
            
            // Add an employee
            await prisma.employee.create({
                data: {
                    companyId: company.id!,
                    name: 'Jane Doe',
                    email: 'jane@example.com',
                    role: 'ADMIN'
                }
            });
            
            await expect(softDeleteCompany(company.id!))
                .rejects
                .toThrow();
        });
    });
});
