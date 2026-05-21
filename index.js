require("dotenv").config();

const fs = require("fs");
const path = require("path");
const discordTranscripts = require("discord-html-transcripts");

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits,
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const DATA_PATH = path.join(__dirname, "data", "tickets.json");

function loadData() {
  if (!fs.existsSync(DATA_PATH)) {
    fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
    fs.writeFileSync(
      DATA_PATH,
      JSON.stringify({ lastId: 0, openTickets: {} }, null, 2)
    );
  }

  return JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
}

function saveData(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

function createTicketId(data) {
  data.lastId += 1;
  return String(data.lastId).padStart(4, "0");
}

function getTicketConfig(type) {
  const configs = {
    denuncia: {
      label: "Denúncia",
      emoji: "🚨",
      prefix: "denuncia",
      color: "#ff3333",
      image: "ticket-denuncia.png",
      description:
        "Envie as informações abaixo:\n\n• Nome do jogador\n• ID do jogador\n• O que aconteceu\n• Prints, vídeos ou provas\n\nA equipe irá analisar sua denúncia.",
    },

    duvida: {
      label: "Dúvida",
      emoji: "❓",
      prefix: "duvida",
      color: "#3399ff",
      image: "ticket-duvida.png",
      description:
        "Explique sua dúvida com detalhes.\n\nQuanto mais informação você enviar, mais rápido a equipe consegue te ajudar.",
    },

    transferencia: {
      label: "Transferência",
      emoji: "🔁",
      prefix: "transferencia",
      color: "#ffaa00",
      image: "ticket-transferencia.png",
      description:
        "Envie as informações abaixo:\n\n• Seu nome\n• Seu ID\n• Motivo da transferência\n• Informações necessárias para análise\n\nAguarde a equipe responsável.",
    },
  };

  return configs[type];
}

const commands = [
  new SlashCommandBuilder()
    .setName("ticketsetup")
    .setDescription("Cria o painel de tickets")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName("add")
    .setDescription("Adiciona um usuário ao ticket")
    .addUserOption(option =>
      option.setName("usuario").setDescription("Usuário").setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("remove")
    .setDescription("Remove um usuário do ticket")
    .addUserOption(option =>
      option.setName("usuario").setDescription("Usuário").setRequired(true)
    ),
].map(cmd => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

async function registerCommands() {
  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );

  console.log("✅ Comandos registrados.");
}

client.once("ready", async () => {
  console.log(`🤖 Bot ligado como ${client.user.tag}`);
  await registerCommands();
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "ticketsetup") {
        const painelPath = path.join(__dirname, "assets", "painel.png");

        const painel = new AttachmentBuilder(painelPath, {
          name: "painel.png",
        });

        const embed = new EmbedBuilder()
          .setColor("#ff8800")
          .setTitle("🎧 CENTRAL DE ATENDIMENTO BEPI")
          .setDescription(
            [
              "**Bem-vindo à nossa central de atendimento!**",
              "",
              "Escolha abaixo o tipo de atendimento que você precisa.",
              "Nossa equipe especializada está pronta para te ajudar o mais rápido possível.",
              "",
              "ℹ️ **Após abrir um ticket, aguarde um atendente assumir seu chamado.**",
            ].join("\n")
          )
          .setImage("attachment://painel.png")
          .setFooter({ text: "BEPI • Sistema de Tickets" });

        const menu = new StringSelectMenuBuilder()
          .setCustomId("ticket_menu")
          .setPlaceholder("Selecione uma categoria")
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel("Denúncias")
              .setDescription("Reportar infrações")
              .setEmoji("🚨")
              .setValue("denuncia"),

            new StringSelectMenuOptionBuilder()
              .setLabel("Dúvidas")
              .setDescription("Tirar dúvidas")
              .setEmoji("❓")
              .setValue("duvida"),

            new StringSelectMenuOptionBuilder()
              .setLabel("Transferência")
              .setDescription("Solicitar transferência")
              .setEmoji("🔁")
              .setValue("transferencia")
          );

        const row = new ActionRowBuilder().addComponents(menu);

        return interaction.reply({
          embeds: [embed],
          files: [painel],
          components: [row],
        });
      }

      if (interaction.commandName === "add") {
        const user = interaction.options.getUser("usuario");

        if (!interaction.channel.topic) {
          return interaction.reply({
            content: "❌ Use isso dentro de um ticket.",
            ephemeral: true,
          });
        }

        await interaction.channel.permissionOverwrites.edit(user.id, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
        });

        return interaction.reply({
          content: `✅ ${user} foi adicionado.`,
          ephemeral: true,
        });
      }

      if (interaction.commandName === "remove") {
        const user = interaction.options.getUser("usuario");

        if (!interaction.channel.topic) {
          return interaction.reply({
            content: "❌ Use isso dentro de um ticket.",
            ephemeral: true,
          });
        }

        await interaction.channel.permissionOverwrites.delete(user.id);

        return interaction.reply({
          content: `✅ ${user} foi removido.`,
          ephemeral: true,
        });
      }
    }

    if (interaction.isStringSelectMenu()) {
      if (interaction.customId !== "ticket_menu") return;

      const data = loadData();

      if (data.openTickets[interaction.user.id]) {
        return interaction.reply({
          content: "⚠️ Você já possui um ticket aberto.",
          ephemeral: true,
        });
      }

      const type = interaction.values[0];
      const config = getTicketConfig(type);
      const guild = interaction.guild;

      const staffRole = guild.roles.cache.find(
        role => role.name === process.env.STAFF_ROLE_NAME
      );

      if (!staffRole) {
        return interaction.reply({
          content: `❌ Cargo ${process.env.STAFF_ROLE_NAME} não encontrado.`,
          ephemeral: true,
        });
      }

      let category = guild.channels.cache.find(
        c =>
          c.name === process.env.TICKET_CATEGORY_NAME &&
          c.type === ChannelType.GuildCategory
      );

      if (!category) {
        category = await guild.channels.create({
          name: process.env.TICKET_CATEGORY_NAME,
          type: ChannelType.GuildCategory,
        });
      }

      const id = createTicketId(data);
      const channelName = `${config.prefix}-${id}`;

      const ticketChannel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: category.id,
        topic: interaction.user.id,
        permissionOverwrites: [
          {
            id: guild.id,
            deny: [PermissionFlagsBits.ViewChannel],
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
          {
            id: staffRole.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.ManageChannels,
            ],
          },
        ],
      });

      data.openTickets[interaction.user.id] = {
        channelId: ticketChannel.id,
        type,
        id,
        createdAt: Date.now(),
        claimedBy: null,
      };

      saveData(data);

      const imagePath = path.join(__dirname, "assets", config.image);

      const image = new AttachmentBuilder(imagePath, {
        name: config.image,
      });

      const embed = new EmbedBuilder()
        .setColor(config.color)
        .setDescription(
          `${interaction.user}\n\n${config.description}\n\n🆔 Ticket: ${channelName}`
        )
        .setImage(`attachment://${config.image}`);

      const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("claim_ticket")
          .setLabel("Assumir")
          .setEmoji("👤")
          .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
          .setCustomId("add_info")
          .setLabel("Adicionar")
          .setEmoji("➕")
          .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
          .setCustomId("remove_info")
          .setLabel("Remover")
          .setEmoji("➖")
          .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
          .setCustomId("close_ticket")
          .setLabel("Fechar")
          .setEmoji("🔒")
          .setStyle(ButtonStyle.Danger)
      );

      await ticketChannel.send({
        content: `${interaction.user} | ${staffRole}`,
        embeds: [embed],
        files: [image],
        components: [buttons],
      });

      return interaction.reply({
        content: `✅ Ticket criado: ${ticketChannel}`,
        ephemeral: true,
      });
    }

    if (interaction.isButton()) {
      const data = loadData();

      const ownerId = interaction.channel.topic;
      const ticketData = data.openTickets[ownerId];

      if (!ticketData) {
        return interaction.reply({
          content: "❌ Ticket inválido.",
          ephemeral: true,
        });
      }

      const staffRole = interaction.guild.roles.cache.find(
        role => role.name === process.env.STAFF_ROLE_NAME
      );

      const isStaff =
        staffRole && interaction.member.roles.cache.has(staffRole.id);

      const isOwner = ownerId === interaction.user.id;

      if (interaction.customId === "claim_ticket") {
        if (!isStaff) {
          return interaction.reply({
            content: "❌ Apenas staff pode assumir.",
            ephemeral: true,
          });
        }

        ticketData.claimedBy = interaction.user.id;
        data.openTickets[ownerId] = ticketData;
        saveData(data);

        return interaction.reply({
          content: `✅ Ticket assumido por ${interaction.user}.`,
        });
      }

      if (interaction.customId === "add_info") {
        return interaction.reply({
          content: "Use `/add @usuario` para adicionar alguém ao ticket.",
          ephemeral: true,
        });
      }

      if (interaction.customId === "remove_info") {
        return interaction.reply({
          content: "Use `/remove @usuario` para remover alguém do ticket.",
          ephemeral: true,
        });
      }

      if (interaction.customId === "close_ticket") {
        if (!isStaff && !isOwner) {
          return interaction.reply({
            content: "❌ Apenas staff ou dono do ticket pode fechar.",
            ephemeral: true,
          });
        }

        const modal = new ModalBuilder()
          .setCustomId("close_ticket_modal")
          .setTitle("Fechar Ticket");

        const reasonInput = new TextInputBuilder()
          .setCustomId("close_reason")
          .setLabel("Motivo do fechamento")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        const row = new ActionRowBuilder().addComponents(reasonInput);

        modal.addComponents(row);

        return interaction.showModal(modal);
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId !== "close_ticket_modal") return;

      const data = loadData();

      const ownerId = interaction.channel.topic;
      const ticketData = data.openTickets[ownerId];

      if (!ticketData) {
        return interaction.reply({
          content: "❌ Ticket inválido.",
          ephemeral: true,
        });
      }

      const reason = interaction.fields.getTextInputValue("close_reason");

      await interaction.reply({
        content: "🔒 Fechando ticket...",
      });

      const transcript = await discordTranscripts.createTranscript(
        interaction.channel,
        {
          limit: -1,
          returnType: "attachment",
          filename: `transcript-${interaction.channel.name}.html`,
          saveImages: true,
          poweredBy: false,
        }
      );

      const durationMs = Date.now() - ticketData.createdAt;
      const durationMin = Math.floor(durationMs / 60000);

      const fechadoPath = path.join(__dirname, "assets", "ticket-fechado.png");

      const fechadoImage = new AttachmentBuilder(fechadoPath, {
        name: "ticket-fechado.png",
      });

      const logChannel = interaction.guild.channels.cache.find(
        c =>
          c.name === process.env.LOG_CHANNEL_NAME &&
          c.type === ChannelType.GuildText
      );

      if (logChannel) {
        const config = getTicketConfig(ticketData.type);

        const logEmbed = new EmbedBuilder()
          .setColor("#ff3333")
          .setImage("attachment://ticket-fechado.png")
          .addFields(
            {
              name: "👤 Usuário",
              value: `<@${ownerId}>`,
              inline: true,
            },
            {
              name: "🛠 Fechado por",
              value: `${interaction.user}`,
              inline: true,
            },
            {
              name: "👥 Assumido por",
              value: ticketData.claimedBy
                ? `<@${ticketData.claimedBy}>`
                : "Ninguém",
              inline: true,
            },
            {
              name: "📌 Tipo",
              value: `${config.emoji} ${config.label}`,
              inline: true,
            },
            {
              name: "🆔 Ticket",
              value: interaction.channel.name,
              inline: true,
            },
            {
              name: "⏰ Duração",
              value: `${durationMin} minuto(s)`,
              inline: true,
            },
            {
              name: "📝 Motivo",
              value: reason,
            }
          )
          .setTimestamp();

        await logChannel.send({
          embeds: [logEmbed],
          files: [fechadoImage, transcript],
        });
      }

      delete data.openTickets[ownerId];
      saveData(data);

      setTimeout(async () => {
        await interaction.channel.delete().catch(() => {});
      }, 5000);
    }
  } catch (error) {
    console.error(error);

    if (interaction.replied || interaction.deferred) {
      return interaction.followUp({
        content: "❌ Ocorreu um erro.",
        ephemeral: true,
      });
    }

    return interaction.reply({
      content: "❌ Ocorreu um erro.",
      ephemeral: true,
    });
  }
});

client.login(process.env.TOKEN);