const NAME_REGEX = /^[a-zA-ZñÑáéíóúÁÉÍÓÚ ]+$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^[\d\s\+\-\(\)]+$/; // International phone format
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

//Length validations according to the database schema

export const validateName = (name: string) => {
    if (!name || name.length < 2 || name.length > 100 || !NAME_REGEX.test(name)) {
        throw new Error('Invalid name');
    }
};

export const validateEmail = (email: string) => {
    if (!email || !EMAIL_REGEX.test(email)) {
        throw new Error('Invalid email');
    }
};

export const validatePhone = (phone: string) => {
    if (phone && !PHONE_REGEX.test(phone)) {
        throw new Error('Invalid phone');
    }
};

export const validateDate = (date: string) => {
    if (!date || !DATE_REGEX.test(date)) {
        throw new Error('Invalid date');
    }
};

export const validateAddress = (address: string) => {
    if (address && address.length > 300) {
        throw new Error('Invalid address');
    }
};

export const validateEducation = (education: any) => {
    if (!education.institution || education.institution.length > 100) {
        throw new Error('Invalid institution');
    }

    if (!education.title || education.title.length > 100) {
        throw new Error('Invalid title');
    }

    validateDate(education.startDate);

    if (education.endDate && !DATE_REGEX.test(education.endDate)) {
        throw new Error('Invalid end date');
    }
};

export const validateExperience = (experience: any) => {
    if (!experience.company || experience.company.length > 100) {
        throw new Error('Invalid company');
    }

    if (!experience.position || experience.position.length > 100) {
        throw new Error('Invalid position');
    }

    if (experience.description && experience.description.length > 200) {
        throw new Error('Invalid description');
    }

    validateDate(experience.startDate);

    if (experience.endDate && !DATE_REGEX.test(experience.endDate)) {
        throw new Error('Invalid end date');
    }
};

export const validateCV = (cv: any) => {
    if (typeof cv !== 'object' || !cv.filePath || typeof cv.filePath !== 'string' || !cv.fileType || typeof cv.fileType !== 'string') {
        throw new Error('Invalid CV data');
    }
};

export const validateCandidateData = (data: any) => {
    if (data.id) {
        // If id is provided, we are editing an existing candidate, so fields are not mandatory
        return;
    }

    validateName(data.firstName); 
    validateName(data.lastName); 
    validateEmail(data.email);
    validatePhone(data.phone);
    validateAddress(data.address);

    if (data.educations) {
        for (const education of data.educations) {
            validateEducation(education);
        }
    }

    if (data.workExperiences) {
        for (const experience of data.workExperiences) {
            validateExperience(experience);
        }
    }

    if (data.cv && Object.keys(data.cv).length > 0) {
        validateCV(data.cv);
    }
};

// ============================================================================
// NEW VALIDATORS FOR ATS FUNCTIONALITY
// ============================================================================

/**
 * Validate interview score (must be between 0-100 or null/undefined)
 */
export const validateScore = (score: number | null | undefined) => {
    if (score !== null && score !== undefined) {
        if (typeof score !== 'number' || score < 0 || score > 100) {
            throw new Error('Invalid score: must be between 0 and 100');
        }
    }
};

/**
 * Validate salary range (min must be <= max, both must be positive)
 */
export const validateSalaryRange = (min?: any, max?: any) => {
    if (min !== null && min !== undefined && max !== null && max !== undefined) {
        const minNum = typeof min === 'number' ? min : parseFloat(min);
        const maxNum = typeof max === 'number' ? max : parseFloat(max);
        
        if (isNaN(minNum) || isNaN(maxNum)) {
            throw new Error('Invalid salary values: must be numeric');
        }
        
        if (minNum < 0 || maxNum < 0) {
            throw new Error('Invalid salary values: must be positive');
        }
        
        if (minNum > maxNum) {
            throw new Error('Invalid salary range: minimum cannot be greater than maximum');
        }
    }
};

/**
 * Validate date range (start must be before end)
 */
export const validateDateRange = (startDate: Date | string, endDate?: Date | string | null) => {
    if (endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        
        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
            throw new Error('Invalid date format');
        }
        
        if (start > end) {
            throw new Error('Invalid date range: start date must be before end date');
        }
    }
};

/**
 * Validate URL format
 */
export const validateUrl = (url: string | null | undefined) => {
    if (url) {
        try {
            new URL(url);
        } catch {
            throw new Error('Invalid URL format');
        }
    }
};

/**
 * Generic enum validation helper
 */
export const validateEnum = <T extends object>(
    value: any, 
    enumObject: T, 
    fieldName: string
): value is T[keyof T] => {
    if (value && !Object.values(enumObject).includes(value)) {
        throw new Error(
            `Invalid ${fieldName}: must be one of ${Object.values(enumObject).join(', ')}`
        );
    }
    return true;
};