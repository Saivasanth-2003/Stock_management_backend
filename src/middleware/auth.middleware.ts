import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { User, IUser } from '../models';

export interface AuthRequest extends Request {
    user?: IUser;
}

interface JwtPayload {
    id: string;
    email: string;
}

export const authenticate = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            res.status(401).json({
                success: false,
                message: 'Access denied. No token provided.',
            });
            return;
        }

        const token = authHeader.split(' ')[1];

        const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;

        const user = await User.findById(decoded.id);

        if (!user || !user.isActive) {
            res.status(401).json({
                success: false,
                message: 'Invalid token or user not found.',
            });
            return;
        }

        req.user = user;
        next();
    } catch (error) {
        res.status(401).json({
            success: false,
            message: 'Invalid or expired token.',
        });
    }
};

export const generateToken = (user: IUser): string => {
    const options: jwt.SignOptions = {
        expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    };
    return jwt.sign(
        { id: user._id, email: user.email },
        config.jwtSecret,
        options
    );
};
