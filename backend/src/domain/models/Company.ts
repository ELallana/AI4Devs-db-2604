import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class Company {
    id?: number;
    name: string;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;

    constructor(data: any) {
        this.id = data.id;
        this.name = data.name;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.deletedAt = data.deletedAt;
    }

    async save() {
        const companyData: any = {
            name: this.name
        };

        if (this.id) {
            // Update existing company
            return await prisma.company.update({
                where: { id: this.id },
                data: companyData
            });
        } else {
            // Create new company
            return await prisma.company.create({
                data: companyData
            });
        }
    }

    static async findOne(id: number, includeDeleted: boolean = false): Promise<Company | null> {
        const data = await prisma.company.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            }
        });
        if (!data) return null;
        return new Company(data);
    }

    static async findAll(includeDeleted: boolean = false): Promise<Company[]> {
        const companies = await prisma.company.findMany({
            where: includeDeleted ? {} : { deletedAt: null },
            orderBy: { name: 'asc' }
        });
        return companies.map(c => new Company(c));
    }

    static async findByName(name: string): Promise<Company | null> {
        const data = await prisma.company.findUnique({
            where: { name, deletedAt: null }
        });
        if (!data) return null;
        return new Company(data);
    }

    async softDelete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved company');
        await prisma.company.update({
            where: { id: this.id },
            data: { deletedAt: new Date() }
        });
    }

    async restore(): Promise<void> {
        if (!this.id) throw new Error('Cannot restore unsaved company');
        await prisma.company.update({
            where: { id: this.id },
            data: { deletedAt: null }
        });
    }
}
