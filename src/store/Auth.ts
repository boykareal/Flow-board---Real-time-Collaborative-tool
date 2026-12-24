import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { persist } from "zustand/middleware";

import { ID, Models } from "appwrite";
import { account } from "@/lib/client/config";

type SessionResult = {success:true} | {success: false; error: string}
type JwtResult = string

interface AuthStore {
  session: Models.Session | null;
  jwt: string | null;
  user: Models.User<Models.Preferences> | null;
  hydrated: boolean;
  authChecked: boolean;
  authChecking: boolean;
  authError: string | null;

  checkSession: () => Promise<void>;
  completeOAuthSession: (
    userId: string,
    secret: string,
  ) => Promise<SessionResult>;
  refreshJWT: () => Promise<JwtResult>;
  createOrUpdateProfile: (displayName: string) => Promise<Models.Document>;
  login: (email: string, password: string) => Promise<SessionResult>;
  createAccount: (
    name: string,
    email: string,
    password: string,
  ) => Promise<SessionResult>;
  logout: () => Promise<SessionResult>;
  setHydrated: () => void;
}

export const userAuthStore = create<AuthStore>()(
    persist(
        immer((set, get) => ({
            session: null,
            jwt: null,
            user: null,
            hydrated: false,
            authChecked: false,
            authChecking: false,
            authError: null,

            setHydrated(){
                set({hydrated: true})
            },

            async checkSession(){
                if(get().authChecked || get().authChecking){
                    return;
                }

                set({authChecking: true});

                try {
                    const user = await account.get();
                    const { jwt } = await account.createJWT();
                    set({user,jwt,authError:null});
                } catch (error: unknown) {
                    const message = error instanceof Error ? error.message : "No active Appwrite session.";

                    set({session: null, jwt: null, user: null, authError: message});
                } finally {
                    set({authChecked: true, authChecking: false});
                }
            },

            async completeOAuthSession(userId, secret){
                try {
                    const session = await account.createSession(userId, secret);
                    const [user, { jwt }] = await Promise.all([
                        account.get(),
                        account.createJWT(),
                    ]);
                    set({session, user, jwt, authError:null, authChecked:true, authChecking:false});
                    return { success: true };
                } catch (error:unknown) {
                    const message = error instanceof Error ? error.message : "Unable to create an Appwrite session.";
                    set({session:null, jwt:null, user:null, authError:message, authChecked:true, authChecking:false});
                    return { success:false, error:message };
                }
            },

            async refreshJWT(){
                try {
                    const { jwt } = await account.createJWT();
                    set({jwt});
                    return jwt;
                } catch (error: unknown) {
                    if(typeof error === "object" && error !== null && "code" in error && error.code === 401)
                        {
                        set({session: null, jwt: null, user: null, authChecked: true, authChecking: false});
                    }
                    throw error;
                }
            },

            async createOrUpdateProfile(displayName){
                const jwt = get().jwt || await get().refreshJWT();
                const response = await fetch("/api/profile", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${jwt}`,
                    },
                    body: JSON.stringify({ displayName }),
                });

                const result = await response.json();
                if (!response.ok) {
                    throw new Error(result.error ?? "Unable to save profile");
                }

                return result;
            },

            async login(email, password){
                try {
                    if(email.length === 0 || !email.includes("@") || password.length < 6){
                        return {
                          success: false,
                          error: "Invalid email or password.",
                        };
                    }
                    const session = await account.createEmailPasswordSession(email,password)
                    const[user, {jwt}] = await Promise.all([
                        account.get(),
                        account.createJWT()
                    ])

                    set({session, user, jwt, authChecked: true, authChecking: false})

                    return {success: true}
                } catch (error) {
                    throw error;
                }
            },

            async createAccount(name, email, password){
                try {
                    if(name.length === 0 || email.length === 0 || password.length === 0 || !email.includes("@")){
                        throw new Error(
                          "Your name, email, or password is invalid.",
                        );
                    }

                    await account.create(ID.unique(),email, password, name)
                    return {success:true}
                } catch (error) {
                    throw error;
                }
            },

            async logout(){
                try {
                    await account.deleteSession("current")
                    set({session: null, jwt: null, user:null, authChecked: true, authChecking: false})
                    return { success: true };
                } catch (error: unknown) {
                    if (
                      typeof error === "object" &&
                      error !== null &&
                      "code" in error &&
                      (error.code === 401 || error.code === 404)
                    ) {
                        set({
                            session: null,
                            jwt: null,
                            user: null,
                            authChecked: true,
                            authChecking: false,
                        });
                        return { success: true };
                    }
                    return {
                        success:false,
                        error: error instanceof Error && typeof error?.message === "string" && error.message.trim()
                            ? error.message
                            : "Unable to log out. Please try again."
                    }
                }
            },
        })),
        {
            name: "auth",
            partialize: () => ({}),
            onRehydrateStorage(){
                return (state) => {
                    state?.setHydrated()
                }
            }
        }
    )
)
