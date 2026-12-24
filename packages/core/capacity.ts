// These counts apply to a portable copy. They do not constrain ordinary draft creation.
export const copyLimits = {
  pages: 25,
  images: 12,
  collections: 10,
  items: 40,
  files: 12,
  fileBytes: 2100000,
};
export const snapshotBytes = 8000000;
export type Capacity = Record<keyof typeof copyLimits, number> & {
  posts: number;
  archived: number;
  imagesBytes: number;
  backups: number;
  releases: number;
  submissions: number;
  versions: number;
};
export function capacityRows(data: Capacity) {
  const labels = {
    pages: "Pages and posts including archived",
    images: "Images",
    collections: "Collections",
    items: "Collection records",
    files: "Files",
    fileBytes: "File bytes",
  };
  return (Object.keys(copyLimits) as (keyof typeof copyLimits)[]).map((key) => {
    const used = data[key],
      limit = copyLimits[key];
    return {
      key,
      label: labels[key],
      used,
      limit,
      level:
        used > limit
          ? "over"
          : used === limit
            ? "full"
            : used >= limit * 0.8
              ? "near"
              : "ok",
    };
  });
}
