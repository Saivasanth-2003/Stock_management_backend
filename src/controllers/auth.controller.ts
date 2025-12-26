import { Request, Response } from 'express';
import { User } from '../models';
import { generateToken, AuthRequest } from '../middleware/auth.middleware';
import { config } from '../config/env';

// Login
export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            res.status(400).json({
                success: false,
                message: 'Email and password are required',
            });
            return;
        }

        const user = await User.findOne({ email }).select('+password');

        if (!user) {
            res.status(401).json({
                success: false,
                message: 'Invalid email or password',
            });
            return;
        }

        const isMatch = await user.comparePassword(password);

        if (!isMatch) {
            res.status(401).json({
                success: false,
                message: 'Invalid email or password',
            });
            return;
        }

        if (!user.isActive) {
            res.status(403).json({
                success: false,
                message: 'Account is deactivated',
            });
            return;
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        const token = generateToken(user);

        res.json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                },
            },
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
};

// Get current user
export const getCurrentUser = async (
    req: AuthRequest,
    res: Response
): Promise<void> => {
    try {
        res.json({
            success: true,
            data: {
                id: req.user?._id,
                name: req.user?.name,
                email: req.user?.email,
                role: req.user?.role,
                lastLogin: req.user?.lastLogin,
            },
        });
    } catch (error) {
        console.error('Get current user error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
};

// Logout (client-side token removal, server just acknowledges)
export const logout = async (_req: Request, res: Response): Promise<void> => {
    res.json({
        success: true,
        message: 'Logged out successfully',
    });
};

// Create initial admin user
export const createInitialAdmin = async (): Promise<void> => {
    try {
        const existingAdmin = await User.findOne({ email: config.adminEmail });

        if (!existingAdmin) {
            await User.create({
                name: 'Admin',
                email: config.adminEmail,
                password: config.adminPassword,
                role: 'admin',
            });
            console.log('✅ Initial admin user created');
        }
    } catch (error) {
        console.error('Error creating initial admin:', error);
    }
};
