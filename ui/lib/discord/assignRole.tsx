interface AssignRoleResult {
  success: boolean
  error?: string
  details?: string
  data?: {
    discordUsername: string
    discordUserId: string
    roleId: string
  }
}

interface AssignRoleByIdParams {
  discordUserId: string
  guildId: string
  roleId: string
  botToken: string
}

export async function assignDiscordRoleById({
  discordUserId,
  guildId,
  roleId,
  botToken,
}: AssignRoleByIdParams): Promise<AssignRoleResult> {
  try {
    // Directly assign the role using the Discord user ID
    const roleAssignResponse = await fetch(
      `https://discord.com/api/v10/guilds/${guildId}/members/${discordUserId}/roles/${roleId}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bot ${botToken}`,
        },
      }
    )

    if (!roleAssignResponse.ok) {
      const errorText = await roleAssignResponse.text()
      return {
        success: false,
        error: 'Failed to assign Discord role',
        details: errorText,
      }
    }

    return {
      success: true,
      data: {
        discordUsername: 'N/A', // We don't have username, just ID
        discordUserId: discordUserId,
        roleId: roleId,
      },
    }
  } catch (error) {
    return {
      success: false,
      error: 'Unexpected error during role assignment',
      details: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}
