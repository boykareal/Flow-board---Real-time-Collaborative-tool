import axios from "axios";
import { userAuthStore } from "@/store/Auth";

interface withFreshJWT{
  refresh: () => Promise<string> | Promise<Error>;
}
export async function withFreshJWT<T>(request: (token:string) => Promise<T>,
onSessionExpired: () => void): Promise<T> {
  async function refresh(): Promise<string> {
    try {
      return await userAuthStore.getState().refreshJWT();
    } catch (error: unknown) {
      if (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 401){
          onSessionExpired();
        }
      throw error;
    }
  }

  const token = userAuthStore.getState().jwt || await refresh();
  try {
    return await request(token);
  } catch (error: unknown) {
    if (!axios.isAxiosError(error) || error.response?.status !== 401) {
      throw error;
    }
    const freshToken = await refresh();
    return await request(freshToken);
  }
}
