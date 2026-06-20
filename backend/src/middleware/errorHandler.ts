import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';

/**
 * Base class for application-specific errors
 */
export class AppError extends Error {
    statusCode: number;
    isOperational: boolean;

    constructor(message: string, statusCode: number) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

/**
 * 400 Bad Request - Invalid input data
 */
export class ValidationError extends AppError {
    constructor(message: string) {
        super(message, 400);
    }
}

/**
 * 404 Not Found - Resource doesn't exist
 */
export class NotFoundError extends AppError {
    constructor(message: string) {
        super(message, 404);
    }
}

/**
 * 409 Conflict - Resource already exists or constraint violation
 */
export class ConflictError extends AppError {
    constructor(message: string) {
        super(message, 409);
    }
}

/**
 * 403 Forbidden - Operation not allowed
 */
export class ForbiddenError extends AppError {
    constructor(message: string) {
        super(message, 403);
    }
}

/**
 * Centralized error handler middleware
 * Handles Prisma errors, custom AppErrors, and unexpected errors
 */
export const errorHandler = (
    err: Error,
    req: Request,
    res: Response,
    next: NextFunction
) => {
    // Handle Prisma-specific errors
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
        // P2002: Unique constraint violation
        if (err.code === 'P2002') {
            const target = err.meta?.target as string[] | undefined;
            const field = target ? target.join(', ') : 'field';
            return res.status(409).json({
                error: 'Conflict',
                message: `A record with this ${field} already exists`,
                code: err.code
            });
        }

        // P2025: Record not found
        if (err.code === 'P2025') {
            return res.status(404).json({
                error: 'Not Found',
                message: 'The requested resource was not found',
                code: err.code
            });
        }

        // P2003: Foreign key constraint violation
        if (err.code === 'P2003') {
            const field = err.meta?.field_name as string | undefined;
            return res.status(400).json({
                error: 'Bad Request',
                message: field 
                    ? `Invalid reference: ${field} does not exist`
                    : 'Invalid reference to related resource',
                code: err.code
            });
        }

        // P2014: Relation violation (e.g., trying to delete with dependencies)
        if (err.code === 'P2014') {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'Cannot perform this operation due to related records',
                code: err.code
            });
        }

        // Generic Prisma error
        console.error('Prisma error:', err);
        return res.status(400).json({
            error: 'Database Error',
            message: 'A database error occurred',
            code: err.code
        });
    }

    // Handle Prisma Client initialization errors
    if (err instanceof Prisma.PrismaClientInitializationError) {
        console.error('Prisma initialization error:', err);
        return res.status(503).json({
            error: 'Service Unavailable',
            message: 'Could not connect to the database. Please try again later.'
        });
    }

    // Handle Prisma validation errors
    if (err instanceof Prisma.PrismaClientValidationError) {
        console.error('Prisma validation error:', err);
        return res.status(400).json({
            error: 'Validation Error',
            message: 'Invalid data provided to database operation'
        });
    }

    // Handle custom AppErrors
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            error: err.constructor.name.replace('Error', ''),
            message: err.message
        });
    }

    // Handle validation errors from validator.ts (messages contain "Invalid")
    if (err.message && err.message.includes('Invalid')) {
        return res.status(400).json({
            error: 'Validation Error',
            message: err.message
        });
    }

    // Handle unexpected errors
    console.error('Unhandled error:', err);
    
    // In production, don't expose internal error details
    const isDevelopment = process.env.NODE_ENV !== 'production';
    
    return res.status(500).json({
        error: 'Internal Server Error',
        message: isDevelopment 
            ? err.message 
            : 'An unexpected error occurred. Please try again later.',
        ...(isDevelopment && { stack: err.stack })
    });
};
