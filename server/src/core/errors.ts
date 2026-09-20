export class AppError extends Error {
    readonly statusCode: number;
    readonly isOperational: boolean;

    constructor(statusCode: number, message: string, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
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
