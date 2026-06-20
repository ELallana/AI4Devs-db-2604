import { PrismaClient, ApplicationStatus } from '@prisma/client';

const prisma = new PrismaClient();

export class Application {
    id?: number;
    positionId: number;
    candidateId: number;
    recruiterId?: number | null;
    applicationDate: Date;
    status: ApplicationStatus;
    notes?: string | null;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;

    constructor(data: any) {
        this.id = data.id;
        this.positionId = data.positionId;
        this.candidateId = data.candidateId;
        this.recruiterId = data.recruiterId;
        this.applicationDate = data.applicationDate || new Date();
        this.status = data.status || 'PENDING';
        this.notes = data.notes;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.deletedAt = data.deletedAt;
    }

    async save() {
        const applicationData: any = {
            positionId: this.positionId,
            candidateId: this.candidateId,
            recruiterId: this.recruiterId,
            applicationDate: this.applicationDate,
            status: this.status,
            notes: this.notes
        };

        if (this.id) {
            // Update existing application
            return await prisma.application.update({
                where: { id: this.id },
                data: applicationData
            });
        } else {
            // Create new application
            return await prisma.application.create({
                data: applicationData
            });
        }
    }

    static async findOne(id: number, includeDeleted: boolean = false): Promise<Application | null> {
        const data = await prisma.application.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            }
        });
        if (!data) return null;
        return new Application(data);
    }

    static async findByPosition(positionId: number, includeDeleted: boolean = false): Promise<Application[]> {
        const applications = await prisma.application.findMany({
            where: {
                positionId,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            orderBy: { applicationDate: 'desc' }
        });
        return applications.map(a => new Application(a));
    }

    static async findByCandidate(candidateId: number, includeDeleted: boolean = false): Promise<Application[]> {
        const applications = await prisma.application.findMany({
            where: {
                candidateId,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            orderBy: { applicationDate: 'desc' }
        });
        return applications.map(a => new Application(a));
    }

    async softDelete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved application');
        await prisma.application.update({
            where: { id: this.id },
            data: { deletedAt: new Date() }
        });
    }

    async updateStatus(newStatus: ApplicationStatus, notes?: string): Promise<void> {
        if (!this.id) throw new Error('Cannot update status of unsaved application');
        await prisma.application.update({
            where: { id: this.id },
            data: { 
                status: newStatus,
                ...(notes && { notes })
            }
        });
        this.status = newStatus;
        if (notes) this.notes = notes;
    }
}
