import { Permission } from "node-appwrite";
import { storageId } from "./name.ts";
import { storage } from "../lib/server/config.ts";

export default async function getOrCreateStorage(): Promise<void> {
  try {
    await storage.getBucket(storageId);
    console.log("Storage connected");
  } catch {
    try {
      await storage.createBucket(
        storageId,
        storageId,
        [
          Permission.create("users"),
          Permission.read("any"),
          Permission.read("users"),
          Permission.update("users"),
          Permission.delete("users"),
        ],
        false,
        true,
        10 * 1024 * 1024,
        ["jpg", "png", "gif", "jpeg", "webp", "heic", "pdf", "docx"],
      );

      console.log("Storage Created");
      console.log("Storage Connected");
    } catch (error) {
      console.error("Error creating storage:", error);
    }
  }
}
