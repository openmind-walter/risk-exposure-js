/**
 * Data models for risk exposure calculation
 */

class Bet {
    constructor(betId, marketId, selectionId, side, price, betSize, sizeMatched) {
        this.bet_id = betId;
        this.market_id = marketId;
        this.selection_id = selectionId;
        this.side = side;
        this.price = parseFloat(price);
        this.bet_size = parseFloat(betSize);
        this.size_matched = parseFloat(sizeMatched);
        
        // Calculate potential profit and loss
        this.calculatePotentialOutcomes();
    }
    
    calculatePotentialOutcomes() {
        if (this.side === 'back') {
            // Back bet: profit if selection wins, loss if selection loses
            this.potential_profit = this.bet_size * (this.price - 1);
            this.potential_loss = this.bet_size;
        } else {
            // Lay bet: profit if selection loses, loss if selection wins
            this.potential_profit = this.bet_size;
            this.potential_loss = this.bet_size * (this.price - 1);
        }
    }
    
    static fromCsvRow(row) {
        return new Bet(
            row.bet_id,
            row.market_id,
            row.selection_id,
            row.side,
            row.price,
            row.bet_size,
            row.size_matched
        );
    }
}

class Scenario {
    constructor(combinationId, matchedBets, exposure, portfolio = []) {
        this.combination_id = combinationId;
        this.matched_bets = matchedBets;
        this.exposure = exposure;
        this.portfolio = portfolio;
    }
}

module.exports = { Bet, Scenario };
