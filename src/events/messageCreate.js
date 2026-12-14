
import { Events, EmbedBuilder } from 'discord.js';
import { botConfig } from '../config/bot.js';
import { getCommand } from '../handlers/commandHandler.js';
import { checkCommandPermission } from '../services/commandPermissions.js';

const cooldowns = new Map();
const COLORS = {
    warning: 0xFEE75C,
    error: 0xED4245,
    info: 0x303030
};

const EMOJIS = {
    warning: '<:warning:1562130172004540439>',
    deny: '<:deny:1562121610813513871>'
};

function responseEmbed(color, description) {
    return new EmbedBuilder()
        .setColor(color)
        .setDescription(description);
}

export default {
    name: Events.MessageCreate,

    async execute(message, client) {
        if (!message.guild || message.author.bot) return;

        const prefix = botConfig.commands.prefix;

        if (!message.content.startsWith(prefix)) return;

        const args = message.content
            .slice(prefix.length)
            .trim()
            .split(/\s+/);

        const commandName = args.shift()?.toLowerCase();

        if (!commandName) return;

        const command = getCommand(client, commandName);

        if (!command || command.enabled === false) return;

        if (!command.handlesPermissions) {
            const permission = await checkCommandPermission(
                message,
                command
            );

            if (!permission.allowed) {
                return message.channel.send({
                    embeds: [
                        responseEmbed(
                            COLORS.warning,
                            `${EMOJIS.warning} ${permission.message}`
                        )
                    ]
                });
            }
        }

        const cooldownTime =
            (command.cooldown ?? botConfig.commands.defaultCooldown) * 1000;

        const cooldownKey =
            message.guild.id + ':' +
            message.author.id + ':' +
            command.name;

        const now = Date.now();
        const expiration = cooldowns.get(cooldownKey);

        if (expiration && now < expiration) {
            const remaining = (
                (expiration - now) / 1000
            ).toFixed(1);

            return message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.warning,
                        `${EMOJIS.warning} Please wait **${remaining} seconds** before using this command again.`
                    )
                ]
            });
        }

        cooldowns.set(cooldownKey, now + cooldownTime);

        const timer = setTimeout(() => {
            cooldowns.delete(cooldownKey);
        }, cooldownTime);

        timer.unref?.();

        try {
            await command.execute(client, message, args);
        } catch (error) {
            console.error(
                '[ALTARE] Command error (' + command.name + '):',
                error
            );

            await message.channel.send({
                embeds: [
                    responseEmbed(
                        COLORS.error,
                        `${EMOJIS.deny} An unexpected error occurred while executing this command.`
                    )
                ]
            }).catch(() => {});
        }
    }
};
