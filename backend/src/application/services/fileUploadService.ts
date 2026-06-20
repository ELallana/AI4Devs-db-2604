import multer from 'multer';
import { Request, Response } from 'express';
import fs from 'fs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, '../uploads/');
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now();
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const fileFilter = (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    if (file.mimetype === 'application/pdf' || file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        cb(null, true);
    } else {
        cb(null, false);
    }
};

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 1024 * 1024 * 10 // 10MB
    },
    fileFilter: fileFilter
});

export const uploadFile = (req: Request, res: Response) => {
    const uploader = upload.single('file');
    uploader(req, res, function (err) {
        if (err instanceof multer.MulterError) {
            // Manejo de errores específicos de Multer
            return res.status(500).json({ error: err.message });
        } else if (err) {
            // Otros errores posibles
            return res.status(500).json({ error: err.message });
        }

        // Verificar si el archivo fue rechazado por el filtro de archivos
        if (!req.file) {
            return res.status(400).json({ error: 'Invalid file type, only PDF and DOCX are allowed!' });
        }
        // Si todo está bien, proceder a responder con la ruta del archivo y el tipo de archivo
        res.status(200).json({
            filePath: req.file.path,
            fileType: req.file.mimetype,  // Aquí se añade el tipo de archivo
            fileSize: req.file.size       // Add file size
        });
    });
};

/**
 * Replace existing resume for a candidate
 * This ensures only one resume exists per candidate
 * 
 * @param candidateId - The candidate's ID
 * @param newFilePath - Path to the new resume file
 * @param newFileType - MIME type of the new file
 * @param fileSize - Size of the file in bytes
 * @returns The newly created resume record
 */
export const replaceResume = async (
    candidateId: number,
    newFilePath: string,
    newFileType: string,
    fileSize: number
) => {
    try {
        // 1. Find existing resume for this candidate
        const existingResume = await prisma.resume.findFirst({
            where: { candidateId }
        });
        
        // 2. If exists, delete the old file from filesystem and database record
        if (existingResume) {
            const oldFilePath = existingResume.filePath;
            
            // Delete file from filesystem if it exists
            if (fs.existsSync(oldFilePath)) {
                try {
                    fs.unlinkSync(oldFilePath);
                    console.log(`Deleted old resume file: ${oldFilePath}`);
                } catch (fsError) {
                    console.error(`Failed to delete old resume file: ${oldFilePath}`, fsError);
                    // Continue anyway - database cleanup is more important
                }
            }
            
            // Delete database record
            await prisma.resume.delete({
                where: { id: existingResume.id }
            });
            console.log(`Deleted old resume record for candidate ${candidateId}`);
        }
        
        // 3. Create new resume record
        const newResume = await prisma.resume.create({
            data: {
                candidateId,
                filePath: newFilePath,
                fileType: newFileType,
                fileSize,
                uploadDate: new Date()
            }
        });
        
        console.log(`Created new resume record for candidate ${candidateId}`);
        return newResume;
    } catch (error) {
        console.error('Error replacing resume:', error);
        throw error;
    }
};