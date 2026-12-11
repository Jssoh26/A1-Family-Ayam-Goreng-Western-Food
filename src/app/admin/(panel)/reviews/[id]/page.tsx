import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, outletOptions } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveReviewAction } from "../actions";

export const metadata = { title: "Edit review" };

export default async function EditReview({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("reviews.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [[review], outlets] = await Promise.all([db()`select * from app.reviews where id = ${id}`, outletOptions()]);
  if (!review) notFound();
  return (
    <>
      <PageHeader title="Edit review" back={{ href: "/admin/reviews", label: "Reviews" }}
        description="Only correct mistakes in copying. Never change what the reviewer wrote." />
      <Panel><ReviewForm action={saveReviewAction} review={review} outlets={outlets.map((o) => ({ value: o.id, label: o.name }))} /></Panel>
    </>
  );
}
