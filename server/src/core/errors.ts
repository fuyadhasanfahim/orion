export class AppError extends Error {
    readonly statusCode: number;
    readonly isOperational: boolean;
    // Machine-readable reason the dashboard can branch on (e.g.
    // SUBSCRIPTION_READ_ONLY, PLAN_LIMIT_REACHED); the message stays human.
    readonly code?: string;

    constructor(statusCode: number, message: string, isOperational = true, code?: string) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.code = code;
        Object.setPrototypeOf(this, new.target.prototype);
    }
}

export class NotFoundError extends AppError {
    constructor(message = "Resource not found") {
        super(404, message);
    }
}

export class ValidationError extends AppError {
    constructor(message = "Invalid request data") {
        super(422, message);
    }
}
