import { create } from "zustand";
import axios from "axios";

const API_URL =
  import.meta.env.MODE === "development" ? "http://localhost:5000/api" : "/api";

axios.defaults.withCredentials = true;

// Helper to attach/remove the Bearer token on all axios requests
const setAuthHeader = (token) => {
  if (token) {
    axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete axios.defaults.headers.common["Authorization"];
  }
};

axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const prevRequest = error?.config;

    // Only retry once on 403, and never loop on /refresh or /auth itself
    if (
      error?.response?.status === 403 &&
      !prevRequest?.sent &&
      !prevRequest?.url?.includes("/refresh") &&
      !prevRequest?.url?.includes("/auth")
    ) {
      prevRequest.sent = true;
      try {
        const res = await axios.get(`${API_URL}/refresh`);
        const newAccessToken = res.data.accessToken;

        setAuthHeader(newAccessToken);
        useAuthStore.setState({
          accessToken: newAccessToken,
          user: res.data.user,
          isAuthenticated: true,
        });

        prevRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;
        return axios(prevRequest);
      } catch (refreshError) {
        setAuthHeader(null);
        useAuthStore.setState({
          user: null,
          accessToken: null,
          isAuthenticated: false,
        });
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export const useAuthStore = create((set) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  error: null,
  isLoading: false,
  isCheckingAuth: true,
  message: null,

  signup: async (email, password, name) => {
    set({ isLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/register`, {
        email,
        password,
        name,
      });
      const { accessToken, user } = response.data;
      setAuthHeader(accessToken);

      set({
        user,
        accessToken,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error) {
      set({
        error: error.response?.data?.message || "Error signing up",
        isLoading: false,
      });
      throw error;
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/auth`, {
        email,
        password,
      });
      const { accessToken, user } = response.data;
      setAuthHeader(accessToken);

      set({
        user,
        accessToken,
        isAuthenticated: true,
        error: null,
        isLoading: false,
      });
    } catch (error) {
      set({
        error: error.response?.data?.message || "Error logging in",
        isLoading: false,
      });
      throw error;
    }
  },

  logout: async () => {
    set({ isLoading: true, error: null });
    try {
      await axios.post(`${API_URL}/logout`);
      setAuthHeader(null);

      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        error: null,
        isLoading: false,
      });
    } catch (error) {
      set({
        error: error.response?.data?.message || "Error logging out",
        isLoading: false,
      });
      throw error;
    }
  },

  verifyEmail: async (code) => {
    set({ isLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/verify-email`, { code });
      set({
        user: response.data.user,
        isAuthenticated: true,
        isLoading: false,
      });
      return response.data;
    } catch (error) {
      set({
        error: error.response?.data?.message || "Error verifying email",
        isLoading: false,
      });
      throw error;
    }
  },

  checkAuth: async () => {
    set({ isCheckingAuth: true, error: null });
    try {
      // Hit /refresh instead of /check-auth so page reloads restore the accessToken
      const response = await axios.get(`${API_URL}/refresh`);
      const { accessToken, user } = response.data;

      setAuthHeader(accessToken);

      set({
        user,
        accessToken,
        isAuthenticated: true,
        isCheckingAuth: false,
      });
    } catch (error) {
      setAuthHeader(null);
      set({
        user: null,
        accessToken: null,
        error: null,
        isCheckingAuth: false,
        isAuthenticated: false,
      });
    }
  },

  forgotPassword: async (email) => {
    set({ isLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/forgot-password`, {
        email,
      });
      set({ message: response.data.message, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error:
          error.response?.data?.message || "Error sending reset password email",
      });
      throw error;
    }
  },

  resetPassword: async (token, password) => {
    set({ isLoading: true, error: null });
    try {
      const response = await axios.post(`${API_URL}/reset-password/${token}`, {
        password,
      });
      set({ message: response.data.message, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error.response?.data?.message || "Error resetting password",
      });
      throw error;
    }
  },
}));
