
import { Events, AuditLogEvent } from 'discord.js';

import { checkAntiNuke } from '../services/antinukeService.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

const WEBHOOK_ACTIONS = [
    {
        type: AuditLogEvent.WebhookCreate,
        title: 'Webhook Created'
    },
    {
        type: AuditLogEvent.WebhookDelete,
        title: 'Webhook Deleted'
    },
    {
        type: AuditLogEvent.WebhookUpdate,
        title: 'Webhook Updated'
    }
];

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export default {
    name: Events.WebhooksUpdate,

    async execute(channel, client) {
        if (!channel.guild) return;

        const guild = channel.guild;

        try {
            await wait(1000);

            const results = await Promise.all(
                WEBHOOK_ACTIONS.map(async action => {
                    try {
                        const logs = await guild.fetchAuditLogs({
                            type: action.type,
                            limit: 10
                        });

                        return logs.entries
                            .filter(entry =>
                                entry.extra?.channel?.id === channel.id &&
                                Date.now() - entry.createdTimestamp < 15000 &&
                                entry.executor
                            )
                            .map(entry => ({
                                entry,
                                action
                            }));

                    } catch (error) {
                        console.error(
                            `[JURUKAI LOGGING] Failed to fetch ${action.title} audit logs:`,
                            error
                        );

                        return [];
                    }
                })
            );

            const matches = results
                .flat()
                .sort((a, b) =>
                    b.entry.createdTimestamp - a.entry.createdTimestamp
                );

            if (!matches.length) return;

            // Process each matching audit entry once.
            for (const detected of matches) {
                const { entry, action } = detected;

                const webhookName =
                    entry.changes?.find(change => change.key === 'name')?.new ||
                    entry.target?.name ||
                    'Unknown';

                await sendLog(
                    client,
                    guild,
                    createLogEmbed(
                        action.title,
                        `A webhook was ${action.title.toLowerCase().replace('webhook ', '')} in **${channel.name}**.`,
                        [
                            {
                                name: 'Webhook',
                                value: `${webhookName}\n\`${entry.target?.id || 'Unknown ID'}\``,
                                inline: true
                            },
                            {
                                name: 'Channel',
                                value: `${channel.name}\n\`${channel.id}\``,
                                inline: true
                            },
                            {
                                name: 'Moderator',
                                value: `${entry.executor.tag}\n\`${entry.executor.id}\``,
                                inline: true
                            },
                            {
                                name: 'Reason',
                                value: entry.reason || 'No reason provided'
                            }
                        ]
                    )
                );

                await checkAntiNuke({
                    guild,
                    executor: entry.executor,
                    action: 'webhook',
                    auditAction: action.type
                });

                console.log(
                    `[JURUKAI LOGGING] ${action.title} detected in ${guild.name}.`
                );
            }

        } catch (error) {
            console.error(
                '[JURUKAI LOGGING] Webhook logging failed:',
                error
            );
        }
    }
};
