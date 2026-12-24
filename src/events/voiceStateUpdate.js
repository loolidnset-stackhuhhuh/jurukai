
import { Events, AuditLogEvent } from 'discord.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

import {
    handleVoiceMasterState
} from '../services/voicemasterService.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function findAuditEntry(guild, action, userId, changeType = null) {
    const logs = await guild.fetchAuditLogs({
        type: action,
        limit: 10
    });

    return logs.entries.find(entry => {
        if (entry.target?.id !== userId) return false;
        if (Date.now() - entry.createdTimestamp > 15000) return false;

        if (changeType) {
            return entry.changes?.some(change =>
                change.key.toLowerCase().includes(changeType)
            );
        }

        return true;
    }) || null;
}

export default {
    name: Events.VoiceStateUpdate,

    async execute(oldState, newState, client) {
        const guild = newState.guild || oldState.guild;
        const member = newState.member || oldState.member;

        if (!guild || !member || member.user.bot) return;

        // VoiceMaster runs independently of moderation logging.
        try {
            await handleVoiceMasterState(oldState, newState);
        } catch (error) {
            console.error(
                '[JURUKAI VOICEMASTER] Voice state handling failed:',
                error
            );
        }

        // Existing voice moderation logging.
        try {
            const userId = member.id;

            // Member moved between voice channels.
            if (
                oldState.channelId &&
                newState.channelId &&
                oldState.channelId !== newState.channelId
            ) {
                await wait(1000);

                const entry = await findAuditEntry(
                    guild,
                    AuditLogEvent.MemberMove,
                    userId
                );

                if (!entry?.executor) return;

                await sendLog(
                    client,
                    guild,
                    createLogEmbed(
                        'Member Moved in Voice',
                        `${member.user.tag} was moved to another voice channel.`,
                        [
                            {
                                name: 'Member',
                                value: `${member.user.tag}\n\`${userId}\``,
                                inline: true
                            },
                            {
                                name: 'Moderator',
                                value: `${entry.executor.tag}\n\`${entry.executor.id}\``,
                                inline: true
                            },
                            {
                                name: 'Previous Channel',
                                value: oldState.channel?.name || 'Unknown',
                                inline: true
                            },
                            {
                                name: 'New Channel',
                                value: newState.channel?.name || 'Unknown',
                                inline: true
                            },
                            {
                                name: 'Reason',
                                value: entry.reason || 'No reason provided'
                            }
                        ]
                    )
                );

                return;
            }

            // Member disconnected from a voice channel.
            if (oldState.channelId && !newState.channelId) {
                await wait(1000);

                const entry = await findAuditEntry(
                    guild,
                    AuditLogEvent.MemberDisconnect,
                    userId
                );

                if (!entry?.executor) return;

                await sendLog(
                    client,
                    guild,
                    createLogEmbed(
                        'Member Disconnected from Voice',
                        `${member.user.tag} was disconnected from a voice channel.`,
                        [
                            {
                                name: 'Member',
                                value: `${member.user.tag}\n\`${userId}\``,
                                inline: true
                            },
                            {
                                name: 'Moderator',
                                value: `${entry.executor.tag}\n\`${entry.executor.id}\``,
                                inline: true
                            },
                            {
                                name: 'Voice Channel',
                                value: oldState.channel?.name || 'Unknown'
                            },
                            {
                                name: 'Reason',
                                value: entry.reason || 'No reason provided'
                            }
                        ]
                    )
                );

                return;
            }

            // Server mute and deafen changes.
            const changes = [];

            if (oldState.serverMute !== newState.serverMute) {
                changes.push({
                    type: 'mute',
                    label: newState.serverMute ? 'Server Muted' : 'Server Unmuted'
                });
            }

            if (oldState.serverDeaf !== newState.serverDeaf) {
                changes.push({
                    type: 'deaf',
                    label: newState.serverDeaf ? 'Server Deafened' : 'Server Undeafened'
                });
            }

            if (!changes.length) return;

            await wait(1000);

            const logs = await guild.fetchAuditLogs({
                type: AuditLogEvent.MemberUpdate,
                limit: 10
            });

            const entry = logs.entries.find(auditEntry => {
                if (auditEntry.target?.id !== userId) return false;
                if (Date.now() - auditEntry.createdTimestamp > 15000) return false;

                return changes.some(change =>
                    auditEntry.changes?.some(auditChange =>
                        auditChange.key.toLowerCase().includes(change.type)
                    )
                );
            });

            if (!entry?.executor) return;

            for (const change of changes) {
                await sendLog(
                    client,
                    guild,
                    createLogEmbed(
                        change.label,
                        `${member.user.tag} was ${change.label.toLowerCase()} in voice.`,
                        [
                            {
                                name: 'Member',
                                value: `${member.user.tag}\n\`${userId}\``,
                                inline: true
                            },
                            {
                                name: 'Moderator',
                                value: `${entry.executor.tag}\n\`${entry.executor.id}\``,
                                inline: true
                            },
                            {
                                name: 'Voice Channel',
                                value: newState.channel?.name ||
                                    oldState.channel?.name ||
                                    'Unknown'
                            },
                            {
                                name: 'Reason',
                                value: entry.reason || 'No reason provided'
                            }
                        ]
                    )
                );
            }
        } catch (error) {
            console.error(
                '[JURUKAI LOGGING] Voice moderation logging failed:',
                error
            );
        }
    }
};
