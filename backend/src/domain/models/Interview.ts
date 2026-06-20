import { PrismaClient, InterviewResult } from '@prisma/client';

const prisma = new PrismaClient();

export class Interview {
    id?: number;
    applicationId: number;
    interviewStepId: number;
    employeeId?: number | null;
    interviewDate: Date;
    result: InterviewResult;
    score?: number | null;
    notes?: string | null;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;

    constructor(data: any) {
        this.id = data.id;
        this.applicationId = data.applicationId;
        this.interviewStepId = data.interviewStepId;
        this.employeeId = data.employeeId;
        this.interviewDate = data.interviewDate;
        this.result = data.result || 'PENDING';
        this.score = data.score;
        this.notes = data.notes;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.deletedAt = data.deletedAt;
    }

    async save() {
        const interviewData: any = {
            applicationId: this.applicationId,
            interviewStepId: this.interviewStepId,
            employeeId: this.employeeId,
            interviewDate: this.interviewDate,
            result: this.result,
            score: this.score,
            notes: this.notes
        };

        if (this.id) {
            // Update existing interview
            return await prisma.interview.update({
                where: { id: this.id },
                data: interviewData
            });
        } else {
            // Create new interview
            return await prisma.interview.create({
                data: interviewData
            });
        }
    }

    static async findOne(id: number, includeDeleted: boolean = false): Promise<Interview | null> {
        const data = await prisma.interview.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            }
        });
        if (!data) return null;
        return new Interview(data);
    }

    static async findByApplication(applicationId: number, includeDeleted: boolean = false): Promise<Interview[]> {
        const interviews = await prisma.interview.findMany({
            where: {
                applicationId,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            orderBy: { interviewDate: 'asc' }
        });
        return interviews.map(i => new Interview(i));
    }

    static async findByEmployee(employeeId: number, includeDeleted: boolean = false): Promise<Interview[]> {
        const interviews = await prisma.interview.findMany({
            where: {
                employeeId,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            orderBy: { interviewDate: 'asc' }
        });
        return interviews.map(i => new Interview(i));
    }

    async softDelete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved interview');
        await prisma.interview.update({
            where: { id: this.id },
            data: { deletedAt: new Date() }
        });
    }

    async updateResult(result: InterviewResult, score?: number | null, notes?: string | null): Promise<void> {
        if (!this.id) throw new Error('Cannot update result of unsaved interview');
        await prisma.interview.update({
            where: { id: this.id },
            data: { 
                result,
                ...(score !== undefined && { score }),
                ...(notes !== undefined && { notes })
            }
        });
        this.result = result;
        if (score !== undefined) this.score = score;
        if (notes !== undefined) this.notes = notes;
    }
}
