import { Candidate } from '../../domain/models/Candidate';
import { validateCandidateData, validateUrl, validateDateRange } from '../validator';
import { Education } from '../../domain/models/Education';
import { WorkExperience } from '../../domain/models/WorkExperience';
import { Resume } from '../../domain/models/Resume';
import { replaceResume } from './fileUploadService';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const addCandidate = async (candidateData: any) => {
    try {
        // Validate base candidate data
        validateCandidateData(candidateData);
        
        // Validate new optional fields
        if (candidateData.linkedInUrl) {
            validateUrl(candidateData.linkedInUrl);
        }
        if (candidateData.portfolioUrl) {
            validateUrl(candidateData.portfolioUrl);
        }

        // Validate educations date ranges
        if (candidateData.educations) {
            for (const education of candidateData.educations) {
                validateDateRange(education.startDate, education.endDate);
            }
        }

        // Validate work experiences date ranges
        if (candidateData.workExperiences) {
            for (const experience of candidateData.workExperiences) {
                validateDateRange(experience.startDate, experience.endDate);
            }
        }
    } catch (error: any) {
        throw new Error(error);
    }

    const candidate = new Candidate(candidateData); // Crear una instancia del modelo Candidate
    try {
        const savedCandidate = await candidate.save(); // Guardar el candidato en la base de datos
        const candidateId = savedCandidate.id; // Obtener el ID del candidato guardado

        // Guardar la educación del candidato
        if (candidateData.educations) {
            for (const education of candidateData.educations) {
                const educationModel = new Education(education);
                educationModel.candidateId = candidateId;
                await educationModel.save();
                candidate.education.push(educationModel);
            }
        }

        // Guardar la experiencia laboral del candidato
        if (candidateData.workExperiences) {
            for (const experience of candidateData.workExperiences) {
                const experienceModel = new WorkExperience(experience);
                experienceModel.candidateId = candidateId;
                await experienceModel.save();
                candidate.workExperience.push(experienceModel);
            }
        }

        // Guardar los archivos de CV usando replaceResume (ensures only one resume per candidate)
        if (candidateData.cv && Object.keys(candidateData.cv).length > 0) {
            await replaceResume(
                candidateId,
                candidateData.cv.filePath,
                candidateData.cv.fileType,
                candidateData.cv.fileSize || 0
            );
        }
        return savedCandidate;
    } catch (error: any) {
        if (error.code === 'P2002') {
            // Unique constraint failed on the fields: (`email`)
            throw new Error('The email already exists in the database');
        } else {
            throw error;
        }
    }
};

export const getCandidateById = async (id: number, includeDeleted: boolean = false): Promise<Candidate | null> => {
    try {
        // Use Prisma directly to support soft delete filtering
        const candidateData = await prisma.candidate.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            }
        });
        
        if (!candidateData) return null;
        return new Candidate(candidateData);
    } catch (error: any) {
        throw new Error('Database connection error');
    }
};

/**
 * Soft delete a candidate (sets deletedAt timestamp)
 */
export const softDeleteCandidate = async (id: number): Promise<void> => {
    try {
        await prisma.candidate.update({
            where: { id },
            data: { deletedAt: new Date() }
        });
    } catch (error: any) {
        if (error.code === 'P2025') {
            throw new Error('Candidate not found');
        }
        throw new Error('Error soft deleting candidate');
    }
};

/**
 * Restore a soft-deleted candidate
 */
export const restoreCandidate = async (id: number): Promise<void> => {
    try {
        await prisma.candidate.update({
            where: { id },
            data: { deletedAt: null }
        });
    } catch (error: any) {
        if (error.code === 'P2025') {
            throw new Error('Candidate not found');
        }
        throw new Error('Error restoring candidate');
    }
};

/**
 * Get candidate with all related data including applications
 */
export const getCandidateWithApplications = async (id: number) => {
    try {
        const candidate = await prisma.candidate.findUnique({
            where: { id, deletedAt: null },
            include: {
                applications: {
                    where: { deletedAt: null },
                    include: {
                        position: {
                            include: {
                                company: true
                            }
                        },
                        interviews: {
                            where: { deletedAt: null },
                            include: {
                                interviewStep: {
                                    include: {
                                        interviewType: true
                                    }
                                }
                            }
                        }
                    },
                    orderBy: { applicationDate: 'desc' }
                },
                educations: true,
                workExperiences: true,
                resumes: true
            }
        });
        return candidate;
    } catch (error: any) {
        throw new Error('Error fetching candidate with applications');
    }
};