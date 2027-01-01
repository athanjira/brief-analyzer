const HEIC_MIME_TYPES = new Set([
    "image/heic",
    "image/heif",
    "image/heic-sequence",
    "image/heif-sequence",
]);
const HEIC_EXTENSIONS = [".heic", ".heif"];

export function isHeicFile(file: File): boolean {
    const type = file.type.toLowerCase();
    if (HEIC_MIME_TYPES.has(type)) return true;
    if (type && type !== "application/octet-stream") return false;
    const lowerName = file.name.toLowerCase();
    return HEIC_EXTENSIONS.some((extension) => lowerName.endsWith(extension));
}

export async function convertHeicToJpeg(file: File): Promise<File> {
    const { heicTo } = await import("heic-to");
    const blob = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
    const name = file.name.replace(/\.(heic|heif)$/i, ".jpg");
    const convertedName = /\.jpe?g$/i.test(name) ? name : `${name}.jpg`;
    return new File([blob], convertedName, {
        type: "image/jpeg",
        lastModified: file.lastModified,
    });
}
