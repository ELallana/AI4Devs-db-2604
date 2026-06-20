import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class InterviewType {
    id?: number;
    name: string;
    description?: string | null;
    createdAt?: Date;
    updatedAt?: Date;

    constructor(data: any) {
        this.id = data.id;
        this.name = data.name;
        this.description = data.description;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
    }

    async save() {
        const interviewTypeData: any = {
            name: this.name,
            description: this.description
        };

        if (this.id) {
            // Update existing interview type
            return await prisma.interviewType.update({
                where: { id: this.id },
                data: interviewTypeData
            });
        } else {
            // Create new interview type
            return await prisma.interviewType.create({
                data: interviewTypeData
            });
        }
    }

    static async findOne(id: number): Promise<InterviewType | null> {
        const data = await prisma.interviewType.findUnique({
            where: { id }
        });
        if (!data) return null;
        return new InterviewType(data);
    }

    static async findAll(): Promise<InterviewType[]> {
        const types = await prisma.interviewType.findMany({
            orderBy: { name: 'asc' }
        });
        return types.map(t => new InterviewType(t));
    }

    static async findByName(name: string): Promise<InterviewType | null> {
        const data = await prisma.interviewType.findUnique({
            where: { name }
        });
        if (!data) return null;
        return new InterviewType(data);
    }

    async delete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved interview type');
        await prisma.interviewType.delete({
            where: { id: this.id }
        });
    }
}
