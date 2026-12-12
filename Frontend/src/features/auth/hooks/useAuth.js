import { useContext } from "react";
import { AuthContext } from "../auth.context";
import { login, register, logout } from "../services/auth.api";

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }

    const { user, setuser, loading, submitting, setSubmitting } = context;

    const handleLogin = async ({ email, password }) => {
        setSubmitting(true);
        try {
            const data = await login({ email, password });
            setuser(data.user);
            return data;
        } finally {
            setSubmitting(false);
        }
    };

    const handleRegister = async ({ username, email, password }) => {
        setSubmitting(true);
        try {
            const data = await register({ username, email, password });
            setuser(data.user);
            return data;
        } finally {
            setSubmitting(false);
        }
    };

    const handleLogout = async () => {
        setSubmitting(true);
        try {
            await logout();
            setuser(null);
        } finally {
            setSubmitting(false);
        }
    };

    return { user, loading, submitting, handleLogin, handleRegister, handleLogout };
};
