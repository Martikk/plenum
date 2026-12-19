"use client";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { PanelRightOpen, X } from "lucide-react";

export function RecordPreview({
  title,
  href,
  children,
  label = "Open record",
}: {
  title: string;
  href: string;
  children: ReactNode;
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        aria-label={"Preview " + title}
        title="Preview"
        onClick={() => ref.current?.showModal()}
      >
        <PanelRightOpen size={17} />
      </button>
      <dialog
        className="record-preview"
        aria-label={title}
        ref={ref}
        onClick={(e) => {
          if (
            e.target === e.currentTarget &&
            e.clientX < e.currentTarget.getBoundingClientRect().left
          )
            e.currentTarget.close();
        }}
      >
        <div className="flex justify-between items-start gap-3">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="Close preview"
            className="btn"
            onClick={() => ref.current?.close()}
          >
            <X size={17} />
          </button>
        </div>
        {children}
        <Link
          href={href}
          className="btn btn-primary"
          onClick={() => ref.current?.close()}
        >
          {label} →
        </Link>
      </dialog>
    </>
  );
}
