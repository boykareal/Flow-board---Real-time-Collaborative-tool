import { databases } from "../lib/server/config.ts";
import { db, invitationsId } from "./name.ts";

export async function createInvitationsCollection(): Promise<void> {
  try {
    await databases.createCollection({
      databaseId: db,
      collectionId: invitationsId,
      name: "Board invitations",
      documentSecurity: true,
    });
    for (const key of ["boardId", "senderId", "recipientId", "status"]) {
      await databases.createStringAttribute({
        databaseId: db,
        collectionId: invitationsId,
        key,
        size: key === "status" ? 20 : 36,
        required: true,
      });
    }
  } catch (error) {
    console.error("Could not create invitations collection", error);
  }
}
