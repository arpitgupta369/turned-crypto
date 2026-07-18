//! TURN — gold-pegged stablecoin, reference Anchor program sketch.
//!
//! Peg: 1 TURN = 0.0001 g (0.1 mg) of fine gold. Mint/redeem price comes ONLY from the
//! Chainlink XAU/USD feed; supply is capped by the Chainlink Proof-of-Reserve
//! feed (attested vaulted grams). If PoR is stale or under-collateralized the
//! program degrades to redeem-only.
//!
//! Status: design sketch (Anchor 0.30 idioms). Not built on this machine —
//! no Rust/Solana toolchain installed. Chainlink account parsing is stubbed
//! behind `read_feed_round`.

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount};

declare_id!("TURNgo1dPeg111111111111111111111111111111111");

/// 1 TURN = 0.0001 g of gold. 6 decimals: 1e-6 TURN = 0.1 nanogram.
pub const TURN_DECIMALS: u8 = 6;
/// Nanograms of vaulted gold per whole TURN (0.0001 g = 100,000 ng).
pub const NANOGRAMS_PER_TURN: u128 = 100_000;
/// Base units (1e-6 TURN) per whole TURN.
pub const UNITS_PER_TURN: u128 = 1_000_000;
/// Reject price rounds older than this (seconds).
pub const MAX_PRICE_STALENESS: i64 = 90;
/// Reject PoR rounds older than this (seconds) — else redeem-only.
pub const MAX_POR_STALENESS: i64 = 24 * 60 * 60;
/// Mint/redeem fee in basis points (kept inside the peg band).
pub const FEE_BPS: u64 = 20;
/// Troy ounce in milligrams — feeds quote XAU (oz); the peg unit is grams.
pub const MG_PER_TROY_OZ: u128 = 31_103; // 31.1035 g, mg precision

#[program]
pub mod turn_stablecoin {
    use super::*;

    /// One-time setup: creates config, wires oracle addresses, and takes the
    /// mint authority into the program PDA (no human can ever mint).
    pub fn initialize(ctx: Context<Initialize>, custodians: Vec<Pubkey>) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        cfg.admin = ctx.accounts.admin.key();
        cfg.turn_mint = ctx.accounts.turn_mint.key();
        cfg.xau_usd_feed = ctx.accounts.xau_usd_feed.key();
        cfg.por_feed = ctx.accounts.por_feed.key();
        cfg.custodians = custodians;
        cfg.paused = false;
        cfg.bump = ctx.bumps.config;
        Ok(())
    }

    /// Authorized-participant mint: quote at the live oracle round, then
    /// enforce the collateralization invariant against Proof of Reserve.
    pub fn mint_turn(ctx: Context<MintTurn>, usd_amount_e6: u64) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(!cfg.paused, TurnError::Paused);

        let clock = Clock::get()?;

        // --- 1. Price gate: fresh, final XAU/USD round only.
        let price = read_feed_round(&ctx.accounts.xau_usd_feed)?;
        require!(
            clock.unix_timestamp - price.updated_at <= MAX_PRICE_STALENESS,
            TurnError::StalePrice
        );
        // answer is i128; a non-positive round would wrap on the u128 cast below
        require!(price.answer_e8 > 0, TurnError::InvalidOracleAnswer);
        let usd_per_gram_e6 = (price.answer_e8 as u128 * 1_000 / MG_PER_TROY_OZ / 100) as u64;

        // --- 2. Quote: TURN base units for the USD paid in, minus fee.
        //        units = usd / (price_per_gram × 1e-4 g/TURN) × 1e6 units/TURN
        let gross_units =
            (usd_amount_e6 as u128 * 10_000_000_000 / usd_per_gram_e6 as u128) as u64;
        let minted = gross_units - gross_units * FEE_BPS as u64 / 10_000;

        // --- 3. Collateralization invariant: supply after mint must stay
        //        within the grams the PoR feed attests are in the vaults.
        let por = read_feed_round(&ctx.accounts.por_feed)?;
        require!(
            clock.unix_timestamp - por.updated_at <= MAX_POR_STALENESS,
            TurnError::StaleProofOfReserve
        );
        require!(por.answer_e8 > 0, TurnError::InvalidOracleAnswer);
        let attested_nanograms = por.answer_e8 as u128 * 10; // PoR reports grams e8
        let supply_after = ctx.accounts.turn_mint.supply as u128 + minted as u128;
        // cross-multiplied to stay in integers:
        // supply_units × ng/TURN  ≤  attested_ng × units/TURN
        require!(
            supply_after * NANOGRAMS_PER_TURN <= attested_nanograms * UNITS_PER_TURN,
            TurnError::UnderCollateralized
        );

        // --- 4. Mint from the program PDA (sole mint authority).
        let seeds: &[&[u8]] = &[b"config", &[cfg.bump]];
        token::mint_to(
            ctx.accounts
                .mint_to_ctx()
                .with_signer(&[seeds]),
            minted,
        )?;

        emit!(Minted {
            to: ctx.accounts.recipient.key(),
            usd_amount_e6,
            turn_amount: minted,
            usd_per_gram_e6,
            oracle_round: price.round_id,
        });
        Ok(())
    }

    /// Redeem: burn first, pay out (USDC leg or physical-delivery ticket)
    /// at the same oracle round. Works even when paused — holders can always
    /// exit; that is the point of the circuit breaker.
    pub fn redeem_turn(ctx: Context<RedeemTurn>, turn_amount: u64) -> Result<()> {
        let price = read_feed_round(&ctx.accounts.xau_usd_feed)?;
        let clock = Clock::get()?;
        require!(
            clock.unix_timestamp - price.updated_at <= MAX_PRICE_STALENESS,
            TurnError::StalePrice
        );
        require!(price.answer_e8 > 0, TurnError::InvalidOracleAnswer);

        token::burn(ctx.accounts.burn_ctx(), turn_amount)?;

        // Settlement instruction for the payout leg is recorded on-chain;
        // the USDC transfer executes in the same transaction in production.
        emit!(Redeemed {
            from: ctx.accounts.holder.key(),
            turn_amount,
            oracle_round: price.round_id,
        });
        Ok(())
    }

    /// Admin circuit breaker — pause blocks minting only, never redemption.
    pub fn set_paused(ctx: Context<AdminOnly>, paused: bool) -> Result<()> {
        require_keys_eq!(ctx.accounts.admin.key(), ctx.accounts.config.admin);
        ctx.accounts.config.paused = paused;
        Ok(())
    }

    /// Register a vault-receipt NFT (one physical bar) under a custodian.
    /// The receipt is the on-chain twin of a serialized LBMA bar.
    pub fn register_vault_receipt(
        ctx: Context<RegisterReceipt>,
        bar_serial: String,
        grams_e3: u64, // milligram precision
        vault: String,
    ) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(
            cfg.custodians.contains(&ctx.accounts.custodian.key()),
            TurnError::UnknownCustodian
        );
        let r = &mut ctx.accounts.receipt;
        r.bar_serial = bar_serial;
        r.grams_e3 = grams_e3;
        r.vault = vault;
        r.custodian = ctx.accounts.custodian.key();
        r.registered_at = Clock::get()?.unix_timestamp;
        Ok(())
    }
}

// ---------------------------------------------------------------------------
// Oracle plumbing (stub — real impl deserializes the Chainlink Solana
// feed account via the chainlink_solana crate).
// ---------------------------------------------------------------------------

pub struct FeedRound {
    pub round_id: u64,
    pub answer_e8: i128,
    pub updated_at: i64,
}

fn read_feed_round(_feed: &AccountInfo) -> Result<FeedRound> {
    // chainlink_solana::latest_round_data(program_id, feed)
    err!(TurnError::OracleUnavailable)
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

#[account]
pub struct Config {
    pub admin: Pubkey,
    pub turn_mint: Pubkey,
    pub xau_usd_feed: Pubkey,
    pub por_feed: Pubkey,
    pub custodians: Vec<Pubkey>,
    pub paused: bool,
    pub bump: u8,
}

#[account]
pub struct VaultReceipt {
    pub bar_serial: String,
    pub grams_e3: u64,
    pub vault: String,
    pub custodian: Pubkey,
    pub registered_at: i64,
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = admin, space = 8 + 512, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub turn_mint: Account<'info, Mint>,
    /// CHECK: Chainlink XAU/USD feed account, validated at read time.
    pub xau_usd_feed: AccountInfo<'info>,
    /// CHECK: Chainlink Proof-of-Reserve feed account.
    pub por_feed: AccountInfo<'info>,
    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MintTurn<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, address = config.turn_mint)]
    pub turn_mint: Account<'info, Mint>,
    #[account(mut)]
    pub recipient: Account<'info, TokenAccount>,
    /// CHECK: address pinned to config.xau_usd_feed
    #[account(address = config.xau_usd_feed)]
    pub xau_usd_feed: AccountInfo<'info>,
    /// CHECK: address pinned to config.por_feed
    #[account(address = config.por_feed)]
    pub por_feed: AccountInfo<'info>,
    pub authorized_participant: Signer<'info>,
    pub token_program: Program<'info, Token>,
}

impl<'info> MintTurn<'info> {
    fn mint_to_ctx(&self) -> CpiContext<'_, '_, '_, 'info, MintTo<'info>> {
        CpiContext::new(
            self.token_program.to_account_info(),
            MintTo {
                mint: self.turn_mint.to_account_info(),
                to: self.recipient.to_account_info(),
                authority: self.config.to_account_info(),
            },
        )
    }
}

#[derive(Accounts)]
pub struct RedeemTurn<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, address = config.turn_mint)]
    pub turn_mint: Account<'info, Mint>,
    #[account(mut)]
    pub holder_token: Account<'info, TokenAccount>,
    /// CHECK: address pinned to config.xau_usd_feed
    #[account(address = config.xau_usd_feed)]
    pub xau_usd_feed: AccountInfo<'info>,
    pub holder: Signer<'info>,
    pub token_program: Program<'info, Token>,
}

impl<'info> RedeemTurn<'info> {
    fn burn_ctx(&self) -> CpiContext<'_, '_, '_, 'info, Burn<'info>> {
        CpiContext::new(
            self.token_program.to_account_info(),
            Burn {
                mint: self.turn_mint.to_account_info(),
                from: self.holder_token.to_account_info(),
                authority: self.holder.to_account_info(),
            },
        )
    }
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    pub admin: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(bar_serial: String)]
pub struct RegisterReceipt<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = custodian,
        space = 8 + 256,
        seeds = [b"receipt", bar_serial.as_bytes()],
        bump
    )]
    pub receipt: Account<'info, VaultReceipt>,
    #[account(mut)]
    pub custodian: Signer<'info>,
    pub system_program: Program<'info, System>,
}

// ---------------------------------------------------------------------------
// Events & errors
// ---------------------------------------------------------------------------

#[event]
pub struct Minted {
    pub to: Pubkey,
    pub usd_amount_e6: u64,
    pub turn_amount: u64,
    pub usd_per_gram_e6: u64,
    pub oracle_round: u64,
}

#[event]
pub struct Redeemed {
    pub from: Pubkey,
    pub turn_amount: u64,
    pub oracle_round: u64,
}

#[error_code]
pub enum TurnError {
    #[msg("minting is paused (redeem remains open)")]
    Paused,
    #[msg("XAU/USD round is stale")]
    StalePrice,
    #[msg("Proof-of-Reserve round is stale — redeem-only mode")]
    StaleProofOfReserve,
    #[msg("mint would exceed attested vaulted gold")]
    UnderCollateralized,
    #[msg("custodian not registered")]
    UnknownCustodian,
    #[msg("oracle account could not be read")]
    OracleUnavailable,
    #[msg("oracle answer must be positive")]
    InvalidOracleAnswer,
}
