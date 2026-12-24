import { db } from "./name.ts";
import {createBoardsCollection} from "./boards.collection.ts";
import {createCardsCollection} from "./cards.collection.ts";
import {createColumnsCollection} from "./columns.collection.ts";
import {createCommentsCollection} from "./comments.collection.ts";
import { createMembersCollection } from "./members.collection.ts";
import { createProfilesCollection, ensureProfilesSearchIndex, ensureProfilesAvatarAttribute } from "./profiles.collection.ts";
import { createInvitationsCollection } from "./invitations.collection.ts";
import { databases } from "../lib/server/config.ts";

export default async function getOrCreateDB(): Promise<void> {
  try {
    await databases.get(db);
    console.log("Database Connected");
    await Promise.all([
      createInvitationsCollection(),
      ensureProfilesSearchIndex(),
      ensureProfilesAvatarAttribute(),
    ]);
  } catch {
    try {
      await databases.create(db, db);
      console.log("database created");
      await Promise.all([
        createBoardsCollection(),
        createCardsCollection(),
        createColumnsCollection(),
        createCommentsCollection(),
        createMembersCollection(),
        createProfilesCollection(),
        createInvitationsCollection(),
      ]);
      console.log("Collection created succesfully");
      console.log("Database connected");
    } catch (error) {
      console.log("Error creating databases or collection", error);
    }
  }
}

getOrCreateDB()
