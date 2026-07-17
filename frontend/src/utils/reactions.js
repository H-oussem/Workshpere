export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

// Curated set for the full picker — loose categories, plain unicode literals, no
// external emoji-picker dependency (consistent with this project's no-UI-library ethos).
export const EMOJI_CATEGORIES = [
  {
    label: 'Smileys',
    emoji: [
      '😀', '😁', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😍',
      '🥰', '😘', '😋', '😜', '🤪', '😎', '🥳', '😏', '😒', '🙄',
      '😴', '🤔', '😐', '😢', '😭', '😡', '🤯', '😱', '🥺', '😅',
    ],
  },
  {
    label: 'Gestures',
    emoji: [
      '👍', '👎', '👏', '🙌', '🙏', '💪', '🤝', '👋', '✌️', '🤞',
      '👌', '🤙', '👆', '👇', '👈', '👉', '✋', '🤚', '🫡', '🖐️',
    ],
  },
  {
    label: 'Hearts',
    emoji: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔',
      '💕', '💖', '💗', '💓', '💞', '✨', '⭐', '🔥', '💯', '🎉',
    ],
  },
  {
    label: 'Objects',
    emoji: [
      '🚀', '☕', '🍕', '🎂', '🎁', '📌', '📎', '✅', '❌', '⚠️',
      '💡', '📅', '⏰', '🔔', '🔒', '📈', '📉', '🐛', '🛠️', '💻',
    ],
  },
];
