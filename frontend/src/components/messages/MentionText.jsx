import { splitMentionSegments } from '../../utils/mentionDisplay';

function MentionText({ content, members = [], className = '', mentionClassName = 'font-medium' }) {
  const segments = splitMentionSegments(content, members);

  return (
    <p className={className}>
      {segments.map((segment, index) =>
        segment.mention ? (
          <span key={index} className={mentionClassName}>
            {segment.text}
          </span>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
    </p>
  );
}

export default MentionText;
