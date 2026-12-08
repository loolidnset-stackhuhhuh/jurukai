
import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';

const APPROVE = '<:approve:1562121487165558947>';
const WARNING = '<:warning:1562130172004540439>';

const SUCCESS_COLOR = 0x282A2E;
const ERROR_COLOR = 0xED4245;

function getTargetId(input) {
    if (!input) return null;

    const mention = input.match(/^<@!?(\d{17,20})>$/);
    if (mention) return mention[1];

    return /^\d{17,20}$/.test(input) ? input : null;
}

function errorEmbed(message) {
    return new EmbedBuilder()
        .setColor(ERROR_COLOR)
        .setDescription(`${WARNING} ${message}`);
}

export default {
    name: 'untime',
    aliases: ['uto'],
    cooldown: 3,
    requiredPermission: PermissionFlagsBits.ModerateMembers,
    description: 'Remove a member timeout.',
    usage: ',untime @user',

    async execute(client, message, args) {
        const guild = message.guild;

        if (!guild || !message.member) return;

        if (!args[0]) {
            return message.reply({
                embeds: [
                    errorEmbed('Please mention a user or provide their ID.')
                ]
            });
        }

        const targetId = getTargetId(args[0]);

        if (!targetId) {
            return message.reply({
                embeds: [
                    errorEmbed('Invalid user. Mention a member or provide their ID.')
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            !message.member.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.reply({
                embeds: [
                    errorEmbed('You need the `Moderate Members` permission.')
                ]
            });
        }

        const target = await guild.members.fetch(targetId).catch(() => null);

        if (!target) {
            return message.reply({
                embeds: [
                    errorEmbed("I couldn't find that member in this server.")
                ]
            });
        }

        if (target.id === message.author.id) {
            return message.reply({
                embeds: [errorEmbed('You cannot remove your own timeout.')]
            });
        }

        if (target.id === guild.ownerId || target.id === client.user.id) {
            return message.reply({
                embeds: [errorEmbed('You cannot remove this timeout.')]
            });
        }

        const botMember = guild.members.me;

        if (
            !botMember ||
            !botMember.permissions.has(PermissionFlagsBits.ModerateMembers)
        ) {
            return message.reply({
                embeds: [
                    errorEmbed('I need the `Moderate Members` permission.')
                ]
            });
        }

        if (
            target.roles.highest.comparePositionTo(botMember.roles.highest) >= 0
        ) {
            return message.reply({
                embeds: [
                    errorEmbed('I cannot moderate someone with an equal or higher role than mine.')
                ]
            });
        }

        if (
            message.author.id !== guild.ownerId &&
            target.roles.highest.comparePositionTo(message.member.roles.highest) >= 0
        ) {
            return message.reply({
                embeds: [
                    errorEmbed('You cannot moderate someone with an equal or higher role.')
                ]
            });
        }

        if (!target.isCommunicationDisabled()) {
            return message.reply({
                embeds: [
                    errorEmbed('That user is not currently timed out.')
                ]
            });
        }

        try {
            await target.timeout(
                null,
                `Timeout removed by ${message.author.tag}`
            );
        } catch (error) {
            console.error('[JURUKAI UNTIME] Error:', error);

            return message.reply({
                embeds: [
                    errorEmbed('The timeout could not be removed. Check my permissions and try again.')
                ]
            });
        }

        const dmEmbed = new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setTitle('Your timeout has been removed')
            .setDescription(
                `Your timeout in **${guild.name}** has been removed.`
            )
            .addFields({
                name: 'Moderator',
                value: message.author.tag
            })
            .setTimestamp();

        if (guild.iconURL()) {
            dmEmbed.setThumbnail(guild.iconURL({ size: 256 }));
        }

        try {
            await target.send({ embeds: [dmEmbed] });
        } catch {
            console.warn(`[UNTIME] Could not DM ${target.user.tag}.`);
        }

        const successEmbed = new EmbedBuilder()
            .setColor(SUCCESS_COLOR)
            .setDescription(
                `${APPROVE} ${target}: timeout has been removed.`
            );

        return message.channel.send({
            embeds: [successEmbed]
        });
    }
};
