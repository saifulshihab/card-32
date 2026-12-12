// Loaded lazily: the picker is large and only needed when someone opens it.
import Picker, { Theme } from "emoji-picker-react";

export default function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <Picker
      theme={Theme.DARK}
      lazyLoadEmojis
      previewConfig={{ showPreview: false }}
      onEmojiClick={(data) => onPick(data.emoji)}
    />
  );
}
