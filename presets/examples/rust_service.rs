use std::error::Error;
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LedgerError {
    EmptyAccount,
    ZeroAmount,
    Overflow,
    InsufficientFunds,
}

impl fmt::Display for LedgerError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            LedgerError::EmptyAccount => write!(f, "account id must not be empty"),
            LedgerError::ZeroAmount => write!(f, "amount must be greater than zero"),
            LedgerError::Overflow => write!(f, "balance arithmetic overflow"),
            LedgerError::InsufficientFunds => write!(f, "insufficient funds"),
        }
    }
}

impl Error for LedgerError {}

pub fn apply_delta(account: &str, balance_cents: u64, delta_cents: i64) -> Result<u64, LedgerError> {
    if account.trim().is_empty() {
        return Err(LedgerError::EmptyAccount);
    }
    if delta_cents == 0 {
        return Err(LedgerError::ZeroAmount);
    }
    if delta_cents > 0 {
        balance_cents
            .checked_add(delta_cents as u64)
            .ok_or(LedgerError::Overflow)
    } else {
        let debit = delta_cents.unsigned_abs();
        balance_cents
            .checked_sub(debit)
            .ok_or(LedgerError::InsufficientFunds)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credits_and_debits_safely() {
        assert_eq!(apply_delta("acct-1", 100, 50), Ok(150));
        assert_eq!(apply_delta("acct-1", 100, -40), Ok(60));
        assert_eq!(apply_delta("acct-1", 10, -20), Err(LedgerError::InsufficientFunds));
        assert_eq!(apply_delta("acct-1", u64::MAX, 1), Err(LedgerError::Overflow));
        assert_eq!(apply_delta(" ", 10, 5), Err(LedgerError::EmptyAccount));
    }
}
