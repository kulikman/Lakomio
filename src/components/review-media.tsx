import Image from "next/image";
export type ReviewMediaItem = { id: string; kind: "photo" | "video"; duration: number | null };
export function ReviewMedia({ media }: { media: ReviewMediaItem[] }) {
  return (
    <div className="shop-media mt-3 flex flex-wrap gap-3">
      {media.map((item) =>
        item.kind === "photo" ? (
          <a
            key={item.id}
            href={`/api/review-media/${item.id}`}
            target="_blank"
            rel="noreferrer"
            aria-label="Открыть фото из отзыва"
          >
            <Image
              src={`/api/review-media/${item.id}`}
              alt="Фото покупателя к отзыву"
              width={180}
              height={150}
              className="max-w-full rounded-lg object-contain"
              unoptimized
            />
          </a>
        ) : (
          <div key={item.id} className="max-w-full">
            <video
              controls
              playsInline
              preload="none"
              width={280}
              height={180}
              className="max-w-full rounded-lg"
              poster={`/api/review-media/${item.id}?poster=1`}
              aria-label={`Видео покупателя, ${item.duration} секунд`}
            >
              <source src={`/api/review-media/${item.id}`} type="video/mp4" />
              Ваш браузер не воспроизводит видео.{" "}
              <a href={`/api/review-media/${item.id}`}>Открыть видео</a>
            </video>
            <p className="mt-1 text-xs">Видео · {item.duration} сек.</p>
          </div>
        )
      )}
    </div>
  );
}
