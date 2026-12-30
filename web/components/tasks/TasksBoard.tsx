"use client";

import { useState } from "react";
import type { TaskItemDto, FavoriteTaskDto, BranchDto, PositionDto, StaffDto } from "@/lib/types";
import { addFavorite, deleteFavorite, moveTask, createTask, deleteDoneTasks, deleteTask, uploadPhoto } from "@/lib/api-client";
import { Plus, Trash2, GripVertical, Camera, ArrowRight, ListTodo, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Alert, Avatar, Badge, Button, IconButton, Input, Modal, ModalBody, ModalFooter,
  EmptyState, PageHeader, SegmentedControl, Select, Checkbox, Spinner, Textarea, Field, useConfirm,
} from "@/components/ui";
import { TASK_PRIORITY, TASK_STATUS, metaOr } from "@/lib/status";
import { CATEGORY_LABEL } from "@/lib/taskMeta";
import DoneTaskPicker from "./DoneTaskPicker";
import FavoritesModal from "./FavoritesModal";
import { findFavorite } from "@/lib/favorites";
import TaskDue from "./TaskDue";
import TaskReply from "./TaskReply";
import { useDropQuery } from "@/lib/useDropQuery";
import { usePilot } from "@/components/shell/PilotContext";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "");

// Geniş ekranda sütun zemini: durumun rengi (TaskStatus 0, 1, 2).
const COLUMN_BG: Record<number, string> = { 0: "lg:bg-subtle", 1: "lg:bg-info-soft/70", 2: "lg:bg-success-soft/70" };

export default function TasksBoard({
  initialTasks,
  branch,
  positions,
  staff,
  favorites,
  openNew = false,
}: {
  openNew?: boolean; // ana sayfadaki kısayoldan gelince pencere açık başlar
  initialTasks: TaskItemDto[];
  branch: BranchDto;
  positions: PositionDto[];
  staff: StaffDto[];
  favorites: FavoriteTaskDto[];
}) {
  const pilot = usePilot();
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [tasks, setTasks] = useState<TaskItemDto[]>(initialTasks);
  // router.refresh() yeni liste getirir; useState(initial) güncellenmediği için elle eşitle.
  const [seenInitial, setSeenInitial] = useState(initialTasks);
  if (seenInitial !== initialTasks) {
    setSeenInitial(initialTasks);
    setTasks(initialTasks);
  }
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(openNew);
  useDropQuery(openNew);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null);

  // Drag & Drop Handlers
  // Sürükleme durumu: kaldırılan kart soluklaşıp hafif küçülür, üzerine gelinen sütun
  // vurgulanır, bırakılan kart yeni sütununda bir kez "oturur" (animate-pop-in).
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<number | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false); // tamamlananlardan silinecekler seçiliyor
  const [shownCol, setShownCol] = useState(0); // dar ekranda sütunlar yan yana sığmaz, biri görünür

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(taskId);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setOverCol(null);
  };

  const handleDragOver = (e: React.DragEvent, colId: number) => {
    e.preventDefault(); // Necessary to allow dropping
    if (overCol !== colId) setOverCol(colId);
  };

  const handleDrop = async (e: React.DragEvent, newStatus: number) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    setOverCol(null);
    setDraggingId(null);
    if (tasks.find((t) => t.id === id)?.status !== newStatus) {
      setLandedId(id);
      setTimeout(() => setLandedId((cur) => (cur === id ? null : cur)), 400);
    }
    await moveTo(id, newStatus);
  };

  const moveTo = async (taskId: string, newStatus: number) => {
    const task = tasks.find((t) => t.id === taskId);

    if (!task || task.status === newStatus) return;

    // Optimistic UI update
    const previousTasks = [...tasks];
    setTasks(tasks.map(t => t.id === taskId ? { ...t, status: newStatus } : t));

    try {
      await moveTask(taskId, newStatus);
      router.refresh();
    } catch (err) {
      setTasks(previousTasks); // rollback
      setError(errMsg(err) || "Görev taşınırken hata oluştu.");
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleDelete = async (taskId: string) => {
    const ok = await confirm({
      title: "Görevi sil",
      description: "Bu görev kalıcı olarak silinecek.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;

    const removedIndex = tasks.findIndex(t => t.id === taskId);
    const removed = tasks[removedIndex];
    setTasks(prev => prev.filter(t => t.id !== taskId));

    try {
      await deleteTask(taskId);
      router.refresh();
    } catch (err) {
      if (removed) {
        setTasks(prev => {
          if (prev.some(t => t.id === removed.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(removedIndex, next.length), 0, removed);
          return next;
        });
      }
      setError(errMsg(err) || "Görev silinirken hata oluştu.");
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleDeleteDone = async (ids: string[]) => {
    const one = ids.length === 1;
    const ok = await confirm({
      title: `${ids.length} görev silinsin mi?`,
      description: `${one ? "Görev" : "Görevler"}, fotoğrafları ve cevaplarıyla birlikte kalıcı olarak silinir. Geri alınamaz.`,
      confirmLabel: `${ids.length} görevi sil`,
      tone: "danger",
    });
    if (!ok) return;

    const gone = new Set(ids);
    const previousTasks = tasks;
    setTasks((prev) => prev.filter((t) => !gone.has(t.id)));
    setPicking(false);
    try {
      await deleteDoneTasks(branch.id, ids);
      router.refresh();
    } catch (err) {
      setTasks(previousTasks); // rollback
      setError(errMsg(err) || "Görevler silinirken hata oluştu.");
    }
  };

  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [starring, setStarring] = useState<string | null>(null); // yıldızı işlenen görev
  const [keepFavorite, setKeepFavorite] = useState(false);

  const toggleFavorite = async (task: TaskItemDto) => {
    if (starring) return;
    const existing = findFavorite(favorites, task.title);
    setStarring(task.id);
    setError(null);
    try {
      if (existing) await deleteFavorite(existing.id);
      else await addFavorite({ title: task.title, description: task.description, priority: task.priority, category: task.category, requiresPhoto: task.requiresPhoto, assignedPositionId: task.assignedPositionId });
    } catch (err) {
      setError(errMsg(err) || "Favoriler güncellenemedi.");
    } finally {
      setStarring(null);
      router.refresh();
    }
  };

  const handlePhotoUpload = async (taskId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingTaskId(taskId);
    try {
      const url = await uploadPhoto(file, "task", taskId);
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, photoUrl: url } : t));
    } catch {
      setError("Fotoğraf yüklenemedi.");
      setTimeout(() => setError(null), 3000);
    } finally {
      setUploadingTaskId(null);
      e.target.value = '';
    }
  };

  // Create Task Form State
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<number>(1);
  const [category, setCategory] = useState<number>(0);
  const [assigneeType, setAssigneeType] = useState<"none" | "user" | "position">("none");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [dueDate, setDueDate] = useState("");
  const [requiresPhoto, setRequiresPhoto] = useState(false);

  // Oluşturma da taşıma/silme ile AYNI optimistic desen (tutarlılık): kart geçici id ile
  // ANINDA "Yapılacak"a düşer, createTask dönen gerçek id ile değiştirilir, hata olursa
  // geri alınır + banner. Form alanları yalnız başarıda temizlenir — hata sonrası modal
  // yeniden açılınca girilenler kaybolmasın.
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      branchId: branch.id,
      title,
      description: description || null,
      priority,
      category,
      assignedUserId: assigneeType === "user" ? assigneeId : null,
      assignedPositionId: assigneeType === "position" ? assigneeId : null,
      dueDate: dueDate || null,
      requiresPhoto,
    };
    const tempId = `temp-${Date.now()}`;
    const optimisticTask: TaskItemDto = {
      ...payload,
      id: tempId,
      status: 0, // Yapılacak
      assignedUserName:
        assigneeType === "user" ? staff.find((s) => s.id === assigneeId)?.fullName ?? null : null,
      assignedPositionName:
        assigneeType === "position" ? positions.find((p) => p.id === assigneeId)?.name ?? null : null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      completedByUserId: null,
    };
    setTasks((prev) => [...prev, optimisticTask]);
    setIsModalOpen(false);
    setIsSubmitting(true);
    try {
      const { taskId } = await createTask(payload);
      setTasks((prev) => prev.map((t) => (t.id === tempId ? { ...t, id: taskId } : t)));
      setTitle("");
      setDescription("");
      setPriority(1);
      setCategory(0);
      setAssigneeType("none");
      setAssigneeId("");
      setDueDate("");
      setRequiresPhoto(false);
      setKeepFavorite(false);
      if (keepFavorite && !findFavorite(favorites, payload.title)) {
        const { title, description, priority, category, requiresPhoto, assignedPositionId } = payload;
        // Görev eklendi; favori eklenemezse yalnız onu söyle.
        await addFavorite({ title, description, priority, category, requiresPhoto, assignedPositionId }).catch((err) =>
          setError(errMsg(err) || "Görev eklendi ama favorilere eklenemedi."),
        );
      }
      router.refresh();
    } catch (err) {
      setTasks((prev) => prev.filter((t) => t.id !== tempId)); // rollback — hayalet kart kalmasın
      setError(errMsg(err) || "Görev oluşturulamadı.");
      setTimeout(() => setError(null), 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [0, 1, 2].map((id) => ({ id, ...metaOr(TASK_STATUS, id) }));
  const dotColor: Record<string, string> = {
    neutral: "bg-faint",
    info: "bg-info",
    success: "bg-success",
  };

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="Görevler"
        description="Ekibe iş ata, ilerlemeyi takip et."
        actions={
          <>
            <Button type="button" variant="secondary" leftIcon={<Star />} onClick={() => setFavoritesOpen(true)}>
              Favoriler
            </Button>
            <Button type="button" leftIcon={<Plus />} onClick={() => setIsModalOpen(true)}>
              Görev ekle
            </Button>
          </>
        }
      />

      {error && (
        <Alert tone="danger" className="mb-4" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {tasks.length === 0 && (
        <EmptyState
          bordered
          icon={<ListTodo />}
          title="Henüz görev yok"
          description="İlk görevi ekleyerek başla."
          action={
            <Button type="button" leftIcon={<Plus />} onClick={() => setIsModalOpen(true)}>
              Görev ekle
            </Button>
          }
        />
      )}

      {tasks.length > 0 && (
        <SegmentedControl
          label="Görev durumu"
          className="mb-4 w-full lg:hidden"
          value={shownCol}
          onChange={setShownCol}
          options={columns.map((c) => ({ value: c.id, label: c.label, count: tasks.filter((t) => t.status === c.id).length }))}
        />
      )}

      {tasks.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
          {columns.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.id);
            const canPick = col.id === 2 && colTasks.length > 0;
            const isPicking = canPick && picking;
            return (
              <section
                key={col.id}
                className={`rounded-2xl ring-1 ring-inset transition-[background-color,box-shadow] duration-150 lg:min-h-72 lg:p-2 ${shownCol === col.id ? "" : "max-lg:hidden"} ${
                  overCol === col.id && draggingId ? "bg-accent-soft/60 ring-accent/40" : `ring-transparent ${COLUMN_BG[col.id]}`
                }`}
                onDragOver={(e) => handleDragOver(e, col.id)}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverCol(null);
                }}
                onDrop={(e) => handleDrop(e, col.id)}
              >
                <div className={`flex items-center gap-2 px-2 pb-2.5 pt-1.5 ${canPick && !isPicking ? "max-lg:p-0 max-lg:pb-1" : "max-lg:sr-only"}`}>
                  <span aria-hidden="true" className={`size-2 rounded-full max-lg:hidden ${dotColor[col.tone] ?? "bg-faint"}`} />
                  <h2 className="text-sm font-semibold text-ink max-lg:sr-only">{col.label}</h2>
                  <span className="text-[13px] tabular-nums text-muted max-lg:sr-only">
                    {colTasks.length}
                  </span>
                  {canPick && !isPicking && (
                    <Button type="button" variant="ghost" size="sm" className="-my-2 ml-auto max-lg:my-0" leftIcon={<Trash2 />} onClick={() => setPicking(true)}>
                      Toplu sil
                    </Button>
                  )}
                </div>

                {isPicking && <DoneTaskPicker tasks={colTasks} onCancel={() => setPicking(false)} onDelete={handleDeleteDone} />}

                <div className={`space-y-2 max-lg:space-y-2.5 ${isPicking ? "hidden" : ""}`}>
                  {colTasks.map((task) => {
                    const prio = metaOr(TASK_PRIORITY, task.priority);
                    const isDone = task.status === 2;
                    const starred = !!findFavorite(favorites, task.title);
                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={handleDragEnd}
                        className={`group relative cursor-grab rounded-lg border border-line bg-surface px-3.5 pb-2 pt-3 shadow-xs max-lg:rounded-xl max-lg:px-4 max-lg:pb-2.5 max-lg:pt-3.5 transition-[border-color,opacity,scale,box-shadow] duration-150 hover:border-line-strong active:cursor-grabbing ${
                          draggingId === task.id ? "scale-[0.98] opacity-50" : ""
                        } ${landedId === task.id ? "animate-pop-in" : ""}`}
                      >
                        <GripVertical
                          aria-hidden="true"
                          className="absolute right-2 top-3 hidden size-4 text-faint opacity-0 lg:block transition-opacity group-hover:opacity-100"
                        />
                        <h3
                          className={`text-sm font-medium max-lg:text-[15px] lg:pr-6 ${isDone ? "text-muted" : "text-ink"}`}
                        >
                          <span data-on={isDone} className="ui-strike">{task.title}</span>
                        </h3>

                        {task.description && (
                          <p className="mt-1 line-clamp-2 text-[13px] text-muted">{task.description}</p>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Badge tone={prio.tone} quiet={task.priority < 2}>{prio.label}</Badge>
                          <span className="text-xs text-muted">{CATEGORY_LABEL[task.category] ?? ""}</span>
                          <TaskDue task={task} />
                          {!pilot && task.requiresPhoto && !task.photoUrl && !isDone && <span className="text-xs text-muted">Fotoğraf isteniyor</span>}
                        </div>

                        {task.photoUrl && (
                          <a href={task.photoUrl} target="_blank" rel="noopener noreferrer" draggable={false} className="mt-3 block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={task.photoUrl}
                              alt={`${task.title}: eklenen fotoğraf`}
                              draggable={false}
                              className="h-24 w-full rounded-md border border-line object-cover"
                            />
                          </a>
                        )}

                        <TaskReply task={task} className="mt-3" />

                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2">
                          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                            {task.assignedUserName ? (
                              <>
                                <Avatar name={task.assignedUserName} size="xs" />
                                <span className="truncate">{task.assignedUserName}</span>
                              </>
                            ) : task.assignedPositionName ? (
                              <Badge>{task.assignedPositionName}</Badge>
                            ) : (
                              <span className="text-faint">Atanmadı</span>
                            )}
                          </div>

                          <div className="-mr-1.5 ml-auto flex shrink-0 items-center [&_button]:text-faint [&_label]:text-faint group-hover:[&_button]:text-muted group-hover:[&_label]:text-muted">
                            {uploadingTaskId === task.id ? (
                              <span className="flex size-8 touch:size-10 items-center justify-center">
                                <Spinner />
                              </span>
                            ) : pilot ? null : (
                              <label
                                className="focus-within:ring-2 focus-within:ring-accent/60 flex size-8 touch:size-10 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-ink/[0.05]"
                                title="Kanıt fotoğrafı yükle"
                              >
                                <Camera className="size-4" />
                                <span className="sr-only">Kanıt fotoğrafı yükle</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) => handlePhotoUpload(task.id, e)}
                                />
                              </label>
                            )}
                            {task.status < 2 && (
                              <IconButton
                                type="button"
                                size="sm"
                                className="max-lg:hidden!"
                                label={`${metaOr(TASK_STATUS, task.status + 1).label} sütununa taşı`}
                                onClick={() => moveTo(task.id, task.status + 1)}
                              >
                                <ArrowRight />
                              </IconButton>
                            )}
                            <IconButton
                              type="button"
                              size="sm"
                              label={starred ? "Favorilerden çıkar" : "Favorilere ekle"}
                              aria-pressed={starred}
                              loading={starring === task.id}
                              disabled={task.id.startsWith("temp-")}
                              onClick={() => void toggleFavorite(task)}
                            >
                              <Star className={starred ? "fill-accent text-accent" : undefined} />
                            </IconButton>
                            <IconButton
                              type="button"
                              size="sm"
                              label="Görevi sil"
                              onClick={() => handleDelete(task.id)}
                            >
                              <Trash2 />
                            </IconButton>
                            {task.status < 2 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="ml-1.5 mr-1.5 text-ink! lg:hidden!"
                                onClick={() => moveTo(task.id, task.status + 1)}
                              >
                                {task.status === 0 ? "Başlat" : "Tamamla"}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {colTasks.length === 0 && (
                    <div className="flex flex-col items-center gap-1.5 px-3 pb-6 pt-3 text-center text-[13px] text-muted max-lg:rounded-xl max-lg:border max-lg:border-dashed max-lg:border-line-strong max-lg:py-10">
                      <ListTodo aria-hidden="true" className="size-4" />
                      Görev yok
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {favoritesOpen && (
        <FavoritesModal
          favorites={favorites}
          branchId={branch.id}
          positions={positions.filter((p) => p.isActive)}
          staff={staff}
          onClose={() => setFavoritesOpen(false)}
          onChanged={() => router.refresh()}
        />
      )}

      {isModalOpen && (
        <Modal title="Görev ekle" size="lg" onClose={() => setIsModalOpen(false)}>
          <form onSubmit={handleCreate}>
            <ModalBody>
              <Field label="Başlık" htmlFor="task-title">
                <Input
                  id="task-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Depo derin temizliği"
                />
              </Field>

              <Field label="Açıklama" htmlFor="task-desc" optional>
                <Textarea
                  id="task-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Öncelik" htmlFor="task-priority">
                  <Select
                    id="task-priority"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                  >
                    {[0, 1, 2, 3].map((p) => (
                      <option key={p} value={p}>
                        {metaOr(TASK_PRIORITY, p).label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Kategori" htmlFor="task-category">
                  <Select
                    id="task-category"
                    value={category}
                    onChange={(e) => setCategory(Number(e.target.value))}
                  >
                    {CATEGORY_LABEL.map((label, i) => (
                      <option key={label} value={i}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kime atanacak?" htmlFor="task-assignee-type">
                <Select
                  id="task-assignee-type"
                  value={assigneeType}
                  onChange={(e) => {
                    setAssigneeType(e.target.value as "none" | "user" | "position");
                    setAssigneeId("");
                  }}
                >
                  <option value="none">Atanmamış</option>
                  <option value="user">Bir personele</option>
                  <option value="position">Bir pozisyona</option>
                </Select>
              </Field>
              <Field label="Son gün" htmlFor="task-due" optional>
                <Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </Field>
              </div>

              {assigneeType === "user" && (
                <Field label="Personel" htmlFor="task-assignee">
                  <Select
                    id="task-assignee"
                    required
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                  >
                    <option value="">Personel seç</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}

              {assigneeType === "position" && (
                <Field label="Pozisyon" htmlFor="task-assignee">
                  <Select
                    id="task-assignee"
                    required
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                  >
                    <option value="">Pozisyon seç</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}

              <label className="flex cursor-pointer items-center gap-3 text-sm text-ink">
                <Checkbox checked={keepFavorite} onChange={(e) => setKeepFavorite(e.target.checked)} />
                Favorilere de ekle
              </label>

              {!pilot && <label className="flex cursor-pointer items-start gap-3">
                <Checkbox className="mt-0.5" checked={requiresPhoto} onChange={(e) => setRequiresPhoto(e.target.checked)} />
                <span className="text-sm text-ink">
                  Fotoğraf iste
                  <span className="block text-[13px] text-muted">Fotoğraf eklenmeden tamamlanamaz. Seçmezsen fotoğraf isteğe bağlı kalır.</span>
                </span>
              </label>}
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
                Vazgeç
              </Button>
              <Button type="submit" loading={isSubmitting}>
                Görev ekle
              </Button>
            </ModalFooter>
          </form>
        </Modal>
      )}
    </div>
  );
}
