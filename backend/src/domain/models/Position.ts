import { PrismaClient, PositionStatus, EmploymentType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

const prisma = new PrismaClient();

export class Position {
    id?: number;
    companyId: number;
    interviewFlowId: number;
    hiringManagerId?: number | null;
    title: string;
    description?: string | null;
    status: PositionStatus;
    isVisible: boolean;
    location?: string | null;
    jobDescription?: string | null;
    requirements?: string | null;
    responsibilities?: string | null;
    salaryMin?: Decimal | null;
    salaryMax?: Decimal | null;
    employmentType?: EmploymentType | null;
    benefits?: string | null;
    companyDescription?: string | null;
    applicationDeadline?: Date | null;
    contactInfo?: string | null;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;

    constructor(data: any) {
        this.id = data.id;
        this.companyId = data.companyId;
        this.interviewFlowId = data.interviewFlowId;
        this.hiringManagerId = data.hiringManagerId;
        this.title = data.title;
        this.description = data.description;
        this.status = data.status || 'DRAFT';
        this.isVisible = data.isVisible !== undefined ? data.isVisible : false;
        this.location = data.location;
        this.jobDescription = data.jobDescription;
        this.requirements = data.requirements;
        this.responsibilities = data.responsibilities;
        this.salaryMin = data.salaryMin;
        this.salaryMax = data.salaryMax;
        this.employmentType = data.employmentType;
        this.benefits = data.benefits;
        this.companyDescription = data.companyDescription;
        this.applicationDeadline = data.applicationDeadline;
        this.contactInfo = data.contactInfo;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.deletedAt = data.deletedAt;
    }

    async save() {
        const positionData: any = {
            companyId: this.companyId,
            interviewFlowId: this.interviewFlowId,
            hiringManagerId: this.hiringManagerId,
            title: this.title,
            description: this.description,
            status: this.status,
            isVisible: this.isVisible,
            location: this.location,
            jobDescription: this.jobDescription,
            requirements: this.requirements,
            responsibilities: this.responsibilities,
            salaryMin: this.salaryMin,
            salaryMax: this.salaryMax,
            employmentType: this.employmentType,
            benefits: this.benefits,
            companyDescription: this.companyDescription,
            applicationDeadline: this.applicationDeadline,
            contactInfo: this.contactInfo
        };

        if (this.id) {
            // Update existing position
            return await prisma.position.update({
                where: { id: this.id },
                data: positionData
            });
        } else {
            // Create new position
            return await prisma.position.create({
                data: positionData
            });
        }
    }

    static async findOne(id: number, includeDeleted: boolean = false): Promise<Position | null> {
        const data = await prisma.position.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            }
        });
        if (!data) return null;
        return new Position(data);
    }

    static async findByCompany(companyId: number, includeDeleted: boolean = false): Promise<Position[]> {
        const positions = await prisma.position.findMany({
            where: {
                companyId,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            orderBy: { createdAt: 'desc' }
        });
        return positions.map(p => new Position(p));
    }

    static async findPublic(): Promise<Position[]> {
        const positions = await prisma.position.findMany({
            where: {
                isVisible: true,
                status: 'OPEN',
                deletedAt: null
            },
            orderBy: { createdAt: 'desc' }
        });
        return positions.map(p => new Position(p));
    }

    async softDelete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved position');
        await prisma.position.update({
            where: { id: this.id },
            data: { deletedAt: new Date() }
        });
    }
}
