import { useEffect } from 'react';
import { partitionChannelsByType } from '../../utils/channelDisplay';
import useMessagesStore from '../../store/messagesStore';
import useCallsHistoryStore from '../../store/callsHistoryStore';
import ChannelListSection from './ChannelListSection';
import RecentCallsSection from './RecentCallsSection';

const SKELETON_COUNT = 6;

function MessagesSubSidebar({ currentUserId }) {
  const channels = useMessagesStore((state) => state.channels);
  const activeChannelId = useMessagesStore((state) => state.activeChannelId);
  const isLoadingChannels = useMessagesStore((state) => state.isLoadingChannels);
  const setActiveChannel = useMessagesStore((state) => state.setActiveChannel);
  const openNewMessageModal = useMessagesStore((state) => state.openNewMessageModal);
  const fetchRecentCalls = useCallsHistoryStore((state) => state.fetchRecentCalls);

  useEffect(() => {
    fetchRecentCalls();
  }, [fetchRecentCalls]);

  const { announcements, groups, dms } = partitionChannelsByType(channels);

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
        ) : (
          <>
            <ChannelListSection
              title="Announcements"
              channels={announcements}
              activeChannelId={activeChannelId}
              onSelect={setActiveChannel}
              emptyMessage="No announcements channel"
              showCreate={false}
              onCreate={null}
            />

            <ChannelListSection
              title="Groups"
              channels={groups}
              activeChannelId={activeChannelId}
              onSelect={setActiveChannel}
              emptyMessage="No group channels yet"
              showCreate
              onCreate={openNewMessageModal}
            />

            <ChannelListSection
              title="Direct Messages"
              channels={dms}
              activeChannelId={activeChannelId}
              onSelect={setActiveChannel}
              emptyMessage="No conversations yet"
              showCreate={false}
              onCreate={null}
            />

            <RecentCallsSection />
          </>
        )}
      </div>
    </div>
  );
}

export default MessagesSubSidebar;
