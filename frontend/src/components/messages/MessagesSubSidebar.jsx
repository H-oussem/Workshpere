import useMessagesStore from '../../store/messagesStore';
import ChannelListItem from './ChannelListItem';

const SKELETON_COUNT = 6;

function MessagesSubSidebar({ currentUserId }) {
  const channels = useMessagesStore((state) => state.channels);
  const activeChannelId = useMessagesStore((state) => state.activeChannelId);
  const isLoadingChannels = useMessagesStore((state) => state.isLoadingChannels);
  const setActiveChannel = useMessagesStore((state) => state.setActiveChannel);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-stone-200/60 px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-ink-primary">Messages</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {isLoadingChannels ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: SKELETON_COUNT }, (_, i) => (
              <div key={i} className="flex animate-pulse items-center gap-3 rounded-lg px-3 py-2.5">
                <div className="h-9 w-9 rounded-full bg-stone-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-3/4 rounded bg-stone-100" />
                  <div className="h-2 w-1/2 rounded bg-stone-100" />
                </div>
              </div>
            ))}
          </div>
        ) : channels.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-ink-muted">
            No conversations yet
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {channels.map((channel) => (
              <ChannelListItem
                key={channel.id}
                channel={channel}
                currentUserId={currentUserId}
                isActive={Number(activeChannelId) === Number(channel.id)}
                onSelect={setActiveChannel}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default MessagesSubSidebar;
