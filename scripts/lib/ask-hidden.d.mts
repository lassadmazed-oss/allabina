/** سطرٌ يُكتب في الطرفية بلا أن يظهر. يرجع النصّ، أو null إن أُلغي بـ Ctrl+C. */
export function askHidden(label: string, stdin?: NodeJS.ReadStream, stdout?: { write(text: string): unknown }): Promise<string | null>
