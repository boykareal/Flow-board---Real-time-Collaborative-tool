"use client"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link";
import { userAuthStore } from "@/store/Auth";
import {  Query } from "appwrite";
import { client, databases } from "@/lib/client/config";
import { withFreshJWT } from "@/lib/client/auth-request";
import { boardsId, columnsId, db , cardsId} from "@/models/name";
import Column from "@/components/ui/column";
import React, { useState, useEffect } from "react";
import {toast} from "sonner"
import {Dialog,DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger} from '../../../components/ui/dialog'
import axios from "axios";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface boarddata {
  $id: string;
  $databaseId: string;
  $collectionId: string;
  $permissions: string[];
  $createdAt: string;
  $updatedAt: string;
  title: string;
  ownerId: string;
  description: string;
  members: string[];
  memberRoles: string[];
  color: string;
}

interface card {
  $id: string;
  $databaseId: string;
  $collectionId: string;
  $permissions: string[];
  $createdAt: string;
  $updatedAt: string;
  columnId: string;
  boardId: string;
  title: string;
  description: string;
  order: number;
  assigneeId: string;
  duedate: string;
  labels: string[];
  attachementsid: string[];
  createdBy: string;
}

interface MemberProfile {
  userId: string;
  displayName: string;
  bio?: string;
}

interface MemberEdit {
  id: string;
  currentRole: string;
}

interface columns {
  $id: string;
  $databaseId: string;
  $collectionId: string;
  $permissions: string[];
  $createdAt: string;
  $updatedAt: string;
  boardId: string;
  title: string;
  order: number;
}

export default function Boardpage(){
    const[isCreateColumnopen, setisCreateColumnopen] = useState(false);
    const [columns, setcolumns] = useState<columns[]>([]);
    const [boarddata,setboardata] = useState<boarddata | null>(null);
    const [cardscoll,setcardsdata] = useState<card[]>([]);
    const router = useRouter();
    const params = useParams<{boardId: string}>();
    const user = userAuthStore((state) => state.user);
    const hydrated = userAuthStore((state) => state.hydrated);
    const authChecked = userAuthStore((state) => state.authChecked);
    const boardId = params.boardId;
    const [error, seterror] = useState<string | null>(null);
    const [memberToRemove, setMemberToRemove] = useState<string | null>(null);
    const checksession = userAuthStore((state) => state.checkSession);
    const sensors = useSensors(
      useSensor(PointerSensor, {
        activationConstraint: { distance: 8 },
      }),
    );

    const currentUserId = user?.$id;
    const memberIndex = currentUserId ? (boarddata?.members?.indexOf(currentUserId) ?? -1) : -1;
    const role = memberIndex >= 0 ? boarddata?.memberRoles?.[memberIndex] : null;
    const canEdit = role === "owner" || role === "editor";
    const [memberEdit, setMemberToEdit] = useState<MemberEdit | null>(null);
    const [selectedRole, setSelectedRole] = useState("");
    const [searchMemberId, setSearchMemberId] = useState("");
    const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
    const [isAddingMember, setIsAddingMember] = useState(false);
    const [searchResults, setSearchResults] = useState<MemberProfile[]>([]);
    const [isSearchingUsers, setIsSearchingUsers] = useState(false);
    const [searchError, setSearchError] = useState<string>("");
    const [requestedUserIds, setRequestedUserIds] = useState<string[]>([]);
    const [memberProfiles, setMemberProfiles] = useState<Record<string, string>>({});

    useEffect(() => {
      if (!user || !boarddata?.members?.length) {
        setMemberProfiles({});
        return;
      }

      let active = true;
      const loadMemberProfiles = async () => {
        const profiles = await Promise.all(boarddata.members.map(async (memberId) => {
          try {
            const response = await withFreshJWT(
              (token) => axios.get(`/api/profile/${encodeURIComponent(memberId)}`, { headers: { Authorization: `Bearer ${token}` } }),
              () => router.replace("/login"),
            );
            return [memberId, response.data.displayName || "FlowBoard user"];
          } catch {
            return [memberId, "FlowBoard user"];
          }
        }));

        if (active) setMemberProfiles(Object.fromEntries(profiles));
      };

      void loadMemberProfiles();
      return () => { active = false; };
    }, [boarddata?.members, user, router]);

    useEffect(() => {
      const query = searchMemberId.trim();
      if (!isAddMemberOpen || query.length < 2 || !user) {
        setSearchResults([]);
        setIsSearchingUsers(false);
        setSearchError("");
        return;
      }

      let active = true;
      const timeout = setTimeout(async () => {
        setIsSearchingUsers(true);
        setSearchError("");
        try {
          const response = await withFreshJWT(
            (token) => axios.get(`/api/users/search?q=${encodeURIComponent(query)}`, { headers: { Authorization: `Bearer ${token}` } }),
            () => router.replace("/login"),
          );
          if (active) setSearchResults(response.data.users);
        } catch (err:unknown) {
          if (active) {
            setSearchResults([]);
              const message = axios.isAxiosError<{ error?: unknown }>(err)
                ? err.response?.data?.error
                : undefined;

            setSearchError(typeof message === "string" ? message : "Could not search profiles. Please try again.");
          }
        } finally {
          if (active) setIsSearchingUsers(false);
        }
      }, 300);

      return () => {
        active = false;
        clearTimeout(timeout);
      };
    }, [searchMemberId, isAddMemberOpen, user, router]);

    useEffect(() => {
      if (!user || !boardId) return;

      const unsubscribe = client.subscribe(
        `databases.${db}.collections.${cardsId}.documents`,
        (response) => {
          const card = response.payload as card;

          if (card?.boardId !== boardId) return;

          setcardsdata((previousCards) => {
            if (response.events.some((event) => event.includes(".create"))) {
              const exists = previousCards.some(
                (existingCard) => existingCard.$id === card.$id,
              );

              return exists ? previousCards : [...previousCards, card];
            }

            if (response.events.some((event) => event.includes(".update"))) {
              return previousCards.map((existingCard) =>
                existingCard.$id === card.$id ? card : existingCard,
              );
            }

            if (response.events.some((event) => event.includes(".delete"))) {
              return previousCards.filter(
                (existingCard) => existingCard.$id !== card.$id,
              );
            }

            return previousCards;
          });
        },
      );

      return unsubscribe;
    }, [user, boardId]);

    async function handleDragEnd({ active, over }: DragEndEvent) {
      if (!over || over.id === active.id || !canEdit) return;

      const draggedCard = cardscoll.find((card) => card.$id === active.id);

      if (!draggedCard) return;

      const targetColumnId = over.data.current?.columnId ??
        (String(over.id).startsWith("column-") ? String(over.id).slice(7) : null);
      if (!targetColumnId) return;

      const sourceColumnId = draggedCard.columnId;
      const sortedCardsIn = (columnId:string) => cardscoll
        .filter((card) => card.columnId === columnId && card.$id !== draggedCard.$id)
        .sort((first, second) => (first.order ?? 0) - (second.order ?? 0));
      const sourceCards = sortedCardsIn(sourceColumnId);
      const targetCards = sourceColumnId === targetColumnId
        ? sourceCards
        : sortedCardsIn(targetColumnId);
      const overCardIndex = over.data.current?.type === "card"
        ? targetCards.findIndex((card) => card.$id === over.id)
        : -1;
      const insertAt = overCardIndex < 0 ? targetCards.length : overCardIndex;
      const destinationCards = [...targetCards];
      destinationCards.splice(insertAt, 0, draggedCard);

      const updates = sourceColumnId === targetColumnId
        ? destinationCards.map((card, order) => ({ id: card.$id, columnId: targetColumnId, order }))
        : [
            ...sourceCards.map((card, order) => ({ id: card.$id, columnId: sourceColumnId, order })),
            ...destinationCards.map((card, order) => ({ id: card.$id, columnId: targetColumnId, order })),
          ];
      const changedUpdates = updates.filter((update) => {
        const card = cardscoll.find((existingCard) => existingCard.$id === update.id);
        if (!card) return false;
        return card.columnId !== update.columnId || card.order !== update.order;
      });
      if (changedUpdates.length === 0) return;

      const previousCards = cardscoll;
      const updatesById = new Map(changedUpdates.map((update) => [update.id, update]));
      setcardsdata((cards) => cards.map((card) => {
        const update = updatesById.get(card.$id);
        return update ? { ...card, columnId: update.columnId, order: update.order } : card;
      }));

      try {
        await withFreshJWT((token) =>
          axios.patch("/api/cards/reorder", { boardId, updates: changedUpdates }, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          () => router.replace("/login"),
        );
      } catch (error) {
        setcardsdata(previousCards);
        toast.error(
          axios.isAxiosError(error)
            ? error.response?.data?.error ?? "Unable to move card."
            : "Unable to move card.",
        );
      }
    }

    const handlerenameColumn = async(e:React.FormEvent<HTMLFormElement>, columnId:string) => {
        try {
            e.preventDefault();

            const formdata = new FormData(e.currentTarget);
            const newColumntitle = formdata.get("newtitle");

            if(typeof newColumntitle !== "string" || newColumntitle.trim().length < 5){
                toast.error("Column name must contain at least 5 characters.");
                return false;
            }

            const newtitle = newColumntitle.trim();

            const response = await withFreshJWT(
              (token) => axios.patch(`/api/columns/${encodeURIComponent(columnId)}`, { title: newtitle }, {
                headers: { Authorization: `Bearer ${token}` },
              }),
              () => router.replace("/login"),
            );
            
            setcolumns((prevcolumns) => prevcolumns.map((column) => column.$id === columnId ? response.data : column));
            toast.success("Column renamed.");
            return true;
        } catch (error) {
            toast.error(
              axios.isAxiosError(error)
                ? error.response?.data?.error ?? "Unable to rename column. Please try again."
                : "Unable to rename column. Please try again.",
            );
            return false;
        }
    }

    const handlesubmit = async(e:React.SubmitEvent<HTMLFormElement>) => {
        try {
            e.preventDefault();
            seterror(null);

            const formData = new FormData(e.currentTarget);
            const ColumnTitle = formData.get("title")

            if (typeof ColumnTitle !== "string" || ColumnTitle.trim().length < 5
            ) {
                seterror("Column title must contain at least 5 characters.");
                return;
            }

            const title = ColumnTitle.trim();

            const response = await withFreshJWT((token) => axios.post("/api/columns", {
                boardId,
                title
            },{
                headers: {
                    Authorization: `Bearer ${token}`
                },
            }
        ), () => router.replace("/login"));

            setcolumns((prev)=> [...prev,response.data]);
            setisCreateColumnopen(false)
        } catch (error) {
            console.error("Could not create Column:", error)

            if(axios.isAxiosError(error)) {
                seterror(
                    error.response?.data?.error ?? "unable to create column. Please try again"
                )
            }else{
                seterror("Something went wrong. Please try again.");
            }
        }
    }

    async function handleDeleteMember(memberId:string) {
      try {
        const response = await withFreshJWT(
          (token) =>
            axios.delete(`/api/boards/${boardId}/members/${memberId}`, {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }),
          () => router.replace("/login"),
        );

       setboardata((previousBoard) => {
         if (!previousBoard) return previousBoard;

         return {
           ...previousBoard,
           members: response.data.members,
           memberRoles: response.data.memberRoles,
         };
       });
        toast.success("Member removed from the board.");
      } catch (error) {
        toast.error(
          axios.isAxiosError(error)
            ? error.response?.data?.error ?? "Unable to remove member."
            : "Unable to remove member.",
        );
      }
    }

    async function handleAddMember(recipientId:string) {
      if (!recipientId) return;

      setIsAddingMember(true);
      try {
        await withFreshJWT(
          (token) =>
            axios.post(
              "/api/invitations",
              { boardId, recipientId },
              { headers: { Authorization: `Bearer ${token}` } },
            ),
          () => router.replace("/login"),
        );
        setRequestedUserIds((ids) => ids.includes(recipientId) ? ids : [...ids, recipientId]);
        toast.success("Invitation sent.");
      } catch (error) {
        toast.error(
          axios.isAxiosError(error)
            ? error.response?.data?.error ?? "Unable to add member."
            : "Unable to add member.",
        );
      } finally {
        setIsAddingMember(false);
      }
    }

    async function onDeleteColumn(columnId:string){
        try {
            const cardsinColumns = cardscoll.filter(
                (card) => card.columnId === columnId
            )

            if(cardsinColumns.length > 0){
                toast.error("Move or delete all cards before deleting this column")
                return;
            } 

            await withFreshJWT((token) => axios.delete(
              "/api/columns/delete",
              {
                data: { columnId },
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              },
            ), () => router.replace("/login"));

            setcolumns((prevcolumns) => prevcolumns.filter((column) => column.$id !== columnId));
        } catch (error:unknown) {
            console.error("Could not delete column: ", error)
             const message = axios.isAxiosError<{ error?: string }>(error)
               ? error.response?.data?.error
               : undefined;
            toast.error(message ?? "Unable to delete column. Please try again.");
        }
    }

    async function setMemberRole(){
      if(!memberEdit?.id || !selectedRole) return;

      try {
        const response = await withFreshJWT(
          (token) =>
            axios.patch(
              `/api/boards/${boardId}/members/${memberEdit.id}/role`,
              {
                role: selectedRole,
              },
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              },
            ),
          () => router.replace("/login"),
        );

         setboardata((previousBoard) => {
           if (!previousBoard) return previousBoard;

           return {
             ...previousBoard,
             members: response.data.members,
             memberRoles: response.data.memberRoles,
           };
         });

        setMemberToEdit(null);
        setSelectedRole("");
        toast.success("Member role updated.");
      } catch (error) {
        toast.error(
          axios.isAxiosError(error)
            ? (error.response?.data?.error ?? "Unable to change member role.")
            : "Something went wrong.",
        );
      }
    }

    useEffect(() => {
        if (!hydrated) return;
        
        void checksession();
    }, [hydrated, checksession]);
   
    useEffect(() => {
        const fetchBoarddata = async () => {
            if(!hydrated || !authChecked){
                return;
            }

            if (!user) {
                router.push("/login");
                return;
            }

            if (!boardId) {
                router.push(`/boards`);
                return;
            }

            try {
                const board = await databases.getDocument<boarddata>(db, boardsId, boardId);
                
                if (!board) {
                    return;
                }
                
                setboardata(board);
                
                const columnsdata = await databases.listDocuments<columns>(
                   db,
                   columnsId,
                   [
                    Query.equal("boardId",boardId),
                    Query.orderAsc("order")
                   ]
                );

                setcolumns(columnsdata.documents);
                
                
                const result = await databases.listDocuments<card>(db, cardsId, [
                   Query.equal("boardId", boardId),
                ]);
    
                setcardsdata(result.documents);
            } catch (error) {
                console.error("Could not fetch board data:", error);
            }
        }
        fetchBoarddata();
    },[hydrated, authChecked, user, boardId, router]);

    if (!hydrated || !authChecked || !user) {
        return null;
    }

    return (
      <div className="min-h-screen bg-zinc-950 p-5 text-zinc-100 sm:p-8 lg:px-12 lg:py-10">
        <div className="min-w-0 border-b border-zinc-800/80 pb-6">
          <p className="mb-2 text-xs font-semibold tracking-widest text-indigo-400 uppercase">
            Your Workspace
          </p>

          <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
            Board Detail Page
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            organize your tasks and keep your work moving
          </p>

          <div className="mt-5 flex gap-3">
            <Sheet>
              <SheetTrigger className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400">
                Members
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>Board Members</SheetTitle>
                  <SheetDescription>
                    Board members will appear here.
                  </SheetDescription>
                </SheetHeader>
                <div className="mt-6 space-y-3">
                  {boarddata?.members?.map((memberId) => (
                    <div
                      key={memberId}
                      className="flex justify-between rounded-lg border border-zinc-700 p-3"
                    >
                      {memberProfiles[memberId] || "Loading name…"}
                      <DropdownMenu>
                        <DropdownMenuTrigger>...</DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem
                            onClick={() => router.push(`/profile/${memberId}`)}
                          >
                            profile
                          </DropdownMenuItem>
                          {role === "owner" && memberId !== currentUserId && (
                            <>
                              <DropdownMenuItem
                                onClick={() => setMemberToRemove(memberId)}
                              >
                                Remove Member
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  const selectedMemberIndex =
                                    boarddata.members.indexOf(memberId);
                                  const currentRole =
                                    boarddata.memberRoles?.[
                                      selectedMemberIndex
                                    ] ?? "viewer";

                                  setMemberToEdit({
                                    id: memberId,
                                    currentRole,
                                  });
                                  setSelectedRole(currentRole);
                                }}
                              >
                                Change Role
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ))}
                </div>
              </SheetContent>
            </Sheet>

            {role === "owner" && (
              <Dialog
                open={isAddMemberOpen}
                onOpenChange={setIsAddMemberOpen}
              >
                <DialogTrigger className="rounded-lg bg-indigo-600 px-3 py-2">
                  Add Members
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <div className="space-y-4">
                    <DialogHeader>
                      <DialogTitle>Find someone to invite</DialogTitle>
                      <DialogDescription>
                        Search by profile name. They can accept your request from their inbox.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                      <label htmlFor="member-user-search" className="text-sm font-medium">
                        Name
                      </label>
                      <Input
                        id="member-user-search"
                        value={searchMemberId}
                        onChange={(event) => setSearchMemberId(event.target.value)}
                        placeholder="Search profiles"
                        autoComplete="off"
                      />
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {isSearchingUsers && <p className="py-3 text-sm text-zinc-400">Searching…</p>}
                      {!isSearchingUsers && searchError && <p className="py-3 text-sm text-rose-300">{searchError}</p>}
                      {!isSearchingUsers && !searchError && searchMemberId.trim().length >= 2 && searchResults.length === 0 && <p className="py-3 text-sm text-zinc-400">No profiles found.</p>}
                      {searchResults.map((profile) => {
                        const isMember = boarddata?.members?.includes(profile.userId);
                        const requestSent = requestedUserIds.includes(profile.userId);
                        return (
                          <div key={profile.userId} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 p-3">
                            <Link href={`/profile/${encodeURIComponent(profile.userId)}`} onClick={() => setIsAddMemberOpen(false)} className="min-w-0 flex-1 hover:text-indigo-300">
                              <span className="block truncate font-medium">{profile.displayName}</span>
                              {profile.bio && <span className="mt-0.5 block truncate text-xs text-zinc-400">{profile.bio}</span>}
                            </Link>
                            <Button type="button" disabled={isMember || requestSent || isAddingMember} onClick={() => void handleAddMember(profile.userId)} className="shrink-0 rounded-md bg-indigo-600 px-3 py-2 text-xs text-white">
                              {isMember ? "Member" : requestSent ? "Request sent" : isAddingMember ? "Sending…" : "Add member"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    <DialogFooter>
                      <DialogClose
                        type="button"
                        className="rounded-md border border-zinc-700 px-3 py-2 text-sm"
                      >
                        Cancel
                      </DialogClose>
                    </DialogFooter>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </div>

          <AlertDialog
            open={memberToRemove !== null}
            onOpenChange={(open) => {
              if (!open) setMemberToRemove(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove this member?</AlertDialogTitle>
                <AlertDialogDescription>
                  They will be unassigned from their cards and removed from this
                  board.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    const memberId = memberToRemove;
                    setMemberToRemove(null);
                    if (memberId) void handleDeleteMember(memberId);
                  }}
                >
                  Remove member
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Dialog
            open={memberEdit !== null}
            onOpenChange={(open) => {
              if (!open) {
                setMemberToEdit(null);
                setSelectedRole("");
              }
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Change member role</DialogTitle>
                <DialogDescription>
                  Choose the role for member {memberProfiles[memberEdit?.id ?? ""] || "this board member"}.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 py-2">
                <label htmlFor="member-role" className="text-sm font-medium">
                  Role
                </label>
                <select
                  id="member-role"
                  value={selectedRole}
                  onChange={(event) => setSelectedRole(event.target.value)}
                  className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                >
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                  <option value="owner">Owner</option>
                </select>
              </div>

              <DialogFooter>
                <DialogClose className="rounded-md border border-zinc-700 px-3 py-2 text-sm">
                  Cancel
                </DialogClose>
                <Button
                  type="button"
                  className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!selectedRole}
                  onClick={setMemberRole}
                >
                  Save role
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <div className="mt-6">
          <Dialog
            open={isCreateColumnopen}
            onOpenChange={setisCreateColumnopen}
          >
            <DialogTrigger className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none">
              + Add Column
            </DialogTrigger>

            <DialogContent className={"sm:max-w-md"}>
              <DialogHeader>
                <DialogTitle className={"text-xl font-semibold"}>
                  Create Column
                </DialogTitle>
              </DialogHeader>

              <form onSubmit={handlesubmit} className="space-y-6">
                <div className="space-y-2">
                  <label htmlFor="title" className="block text-sm font-medium">
                    Column title
                  </label>
                  <input
                    className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                    id="title"
                    name="title"
                    placeholder="Title"
                    type="text"
                    required
                    minLength={5}
                  ></input>
                </div>

                {error && (
                  <p role="alert" className="text-sm text-red-400">
                    {error}
                  </p>
                )}

                <DialogFooter className={"gap-2"}>
                  <button
                    type="button"
                    className="border-input hover:bg-accent rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
                    onClick={() => setisCreateColumnopen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
                  >
                    Create Column
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="mt-8 grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {columns.map((column) => (
              <div key={column.$id} className="min-w-0">
                <Column
                  columnId={column.$id}
                  boardId={boardId}
                  title={column.title}
                  cards={cardscoll.filter(
                    (card) => card.columnId === column.$id,
                  )}
                  setCardsData={setcardsdata}
                  onrename={(event) => handlerenameColumn(event, column.$id)}
                  onDelete={onDeleteColumn}
                  canEdit={canEdit}
                />
              </div>
            ))}
          </div>
        </DndContext>
      </div>
    );
}
