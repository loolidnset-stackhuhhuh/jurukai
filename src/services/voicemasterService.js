
import {
    ChannelType,
    PermissionFlagsBits
} from 'discord.js';

import {
    getVoiceMasterSettings,
    saveVoiceMasterRoom,
    getVoiceMasterRoom,
    updateVoiceMasterRoomOwner,
    deleteVoiceMasterRoom,
    getGuildVoiceMasterRooms
} from '../database/voicemaster.js';

const OWNER_PERMISSIONS = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.MoveMembers,
    PermissionFlagsBits.MuteMembers,
    PermissionFlagsBits.DeafenMembers
];

async function removeOwnerPermissions(channel, userId) {
    await channel.permissionOverwrites.delete(userId).catch(() => {});
}

async function giveOwnerPermissions(channel, userId) {
    await channel.permissionOverwrites.edit(userId, {
        ViewChannel: true,
        Connect: true,
        ManageChannels: true,
        MoveMembers: true,
        MuteMembers: true,
        DeafenMembers: true
    });
}

export async function createVoiceMasterRoom(member, settings) {
    const guild = member.guild;
    const category = await guild.channels.fetch(settings.category_id).catch(() => null);

    if (!category || category.type !== ChannelType.GuildCategory) {
        throw new Error('VoiceMaster category no longer exists.');
    }

    const room = await guild.channels.create({
        name: `${member.user.username}'s Room`.slice(0, 100),
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.Connect
                ]
            },
            {
                id: member.id,
                allow: OWNER_PERMISSIONS
            }
        ],
        reason: 'VoiceMaster temporary voice room'
    });

    try {
        await saveVoiceMasterRoom({
            channelId: room.id,
            guildId: guild.id,
            ownerId: member.id
        });

        await member.voice.setChannel(room, 'VoiceMaster room created');
        return room;
    } catch (error) {
        await deleteVoiceMasterRoom(room.id).catch(() => {});
        await room.delete('VoiceMaster room setup failed').catch(() => {});
        throw error;
    }
}

export async function handleVoiceMasterState(oldState, newState) {
    const guild = newState.guild || oldState.guild;
    const member = newState.member || oldState.member;

    if (!guild || !member || member.user.bot) return;

    const settings = await getVoiceMasterSettings(guild.id);
    if (!settings) return;

    // Create a temporary room when a member joins Join to Create.
    if (
        newState.channelId &&
        newState.channelId === settings.join_channel_id &&
        oldState.channelId !== newState.channelId
    ) {
        try {
            await createVoiceMasterRoom(member, settings);
        } catch (error) {
            console.error('[JURUKAI VOICEMASTER] Room creation failed:', error);
        }
    }

    // Clean up the previous temporary room after the member leaves it.
    if (oldState.channelId && oldState.channelId !== newState.channelId) {
        const oldRoom = await getVoiceMasterRoom(oldState.channelId);

        if (oldRoom) {
            const oldChannel = await guild.channels.fetch(oldState.channelId).catch(() => null);

            if (!oldChannel || oldChannel.members.size === 0) {
                await deleteVoiceMasterRoom(oldState.channelId);

                if (oldChannel) {
                    await oldChannel.delete('VoiceMaster room became empty').catch(() => {});
                }

                return;
            }

            // If the owner left, assign ownership to a remaining member.
            if (oldRoom.owner_id === member.id) {
                const nextOwner = oldChannel.members.first();

                if (nextOwner) {
                    await updateVoiceMasterRoomOwner(oldChannel.id, nextOwner.id);
                    await removeOwnerPermissions(oldChannel, member.id);
                    await giveOwnerPermissions(oldChannel, nextOwner.id);

                    console.log(
                        `[JURUKAI VOICEMASTER] ${nextOwner.user.tag} is now the owner of ${oldChannel.name}.`
                    );
                }
            }
        }
    }
}

export async function getOwnedVoiceMasterRoom(member) {
    const channel = member.voice.channel;

    if (!channel) {
        return { error: 'You must be in a voice channel to use this button.' };
    }

    const room = await getVoiceMasterRoom(channel.id);

    if (!room) {
        return { error: 'This is not a Jurukai VoiceMaster room.' };
    }

    if (room.owner_id !== member.id) {
        return { error: 'Only the room owner can use this control.' };
    }

    return { channel, room };
}

export async function claimVoiceMasterRoom(member) {
    const channel = member.voice.channel;

    if (!channel) {
        return { error: 'You must be in a voice channel to claim a room.' };
    }

    const room = await getVoiceMasterRoom(channel.id);

    if (!room) {
        return { error: 'This is not a Jurukai VoiceMaster room.' };
    }

    const currentOwner = await channel.guild.members
        .fetch(room.owner_id)
        .catch(() => null);

    if (currentOwner?.voice.channelId === channel.id) {
        return { error: 'The current room owner is still in this channel.' };
    }

    await updateVoiceMasterRoomOwner(channel.id, member.id);
    await giveOwnerPermissions(channel, member.id);

    return { success: true, channel };
}

export async function transferVoiceMasterRoom(channel, oldOwnerId, newOwnerId) {
    const target = await channel.guild.members.fetch(newOwnerId).catch(() => null);

    if (!target || target.voice.channelId !== channel.id) {
        return { error: 'The new owner must be in your voice channel.' };
    }

    await updateVoiceMasterRoomOwner(channel.id, newOwnerId);
    await removeOwnerPermissions(channel, oldOwnerId);
    await giveOwnerPermissions(channel, newOwnerId);

    return { success: true, target };
}

export async function listVoiceMasterRooms(guildId) {
    return getGuildVoiceMasterRooms(guildId);
}
