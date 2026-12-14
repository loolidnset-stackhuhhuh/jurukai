
import { Events } from 'discord.js';

import {
    sendLog,
    createLogEmbed
} from '../services/loggingService.js';

const display = value =>
    value === null || value === undefined || value === ''
        ? 'None'
        : String(value);

export default {
    name: Events.GuildUpdate,

    async execute(oldGuild, newGuild, client) {
        try {
            const fields = [];

            const addChange = (label, oldValue, newValue) => {
                if (oldValue === newValue) return;

                fields.push({
                    name: label,
                    value: `**Before:** ${display(oldValue)}\n**After:** ${display(newValue)}`,
                    inline: false
                });
            };

            addChange('Server Name', oldGuild.name, newGuild.name);

            addChange(
                'Description',
                oldGuild.description,
                newGuild.description
            );

            addChange(
                'Verification Level',
                oldGuild.verificationLevel,
                newGuild.verificationLevel
            );

            addChange(
                'Notification Settings',
                oldGuild.defaultMessageNotifications,
                newGuild.defaultMessageNotifications
            );

            addChange(
                'Explicit Content Filter',
                oldGuild.explicitContentFilter,
                newGuild.explicitContentFilter
            );

            addChange(
                'AFK Timeout',
                oldGuild.afkTimeout,
                newGuild.afkTimeout
            );

            addChange(
                'Preferred Locale',
                oldGuild.preferredLocale,
                newGuild.preferredLocale
            );

            addChange(
                'Boost Tier',
                oldGuild.premiumTier,
                newGuild.premiumTier
            );

            addChange(
                'Vanity URL',
                oldGuild.vanityURLCode,
                newGuild.vanityURLCode
            );

            addChange(
                'AFK Voice Channel',
                oldGuild.afkChannelId,
                newGuild.afkChannelId
            );

            addChange(
                'System Channel',
                oldGuild.systemChannelId,
                newGuild.systemChannelId
            );

            addChange(
                'Rules Channel',
                oldGuild.rulesChannelId,
                newGuild.rulesChannelId
            );

            addChange(
                'Community Updates Channel',
                oldGuild.publicUpdatesChannelId,
                newGuild.publicUpdatesChannelId
            );

            if (oldGuild.icon !== newGuild.icon) {
                fields.push({
                    name: 'Server Icon',
                    value: newGuild.iconURL()
                        ? `[View New Icon](${newGuild.iconURL({ size: 1024 })})`
                        : 'Server icon removed.',
                    inline: false
                });
            }

            if (oldGuild.banner !== newGuild.banner) {
                fields.push({
                    name: 'Server Banner',
                    value: newGuild.bannerURL()
                        ? `[View New Banner](${newGuild.bannerURL({ size: 1024 })})`
                        : 'Server banner removed.',
                    inline: false
                });
            }

            if (oldGuild.splash !== newGuild.splash) {
                fields.push({
                    name: 'Server Invite Splash',
                    value: newGuild.splashURL()
                        ? `[View New Splash](${newGuild.splashURL({ size: 1024 })})`
                        : 'Server invite splash removed.',
                    inline: false
                });
            }

            if (!fields.length) return;

            await sendLog(
                client,
                newGuild,
                createLogEmbed(
                    'Server Updated',
                    `Changes were detected in **${newGuild.name}**.`,
                    fields.slice(0, 25)
                )
            );

        } catch (error) {
            console.error('[JURUKAI LOGGING] Server update logging failed:', error);
        }
    }
};
