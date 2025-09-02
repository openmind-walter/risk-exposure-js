/**
 * Main exposure calculation logic ported from Rust
 */

const { Bet, Scenario } = require('./models');

class ExposureCalculator {
    
    /**
     * Calculate net exposure for a portfolio using brute force approach
     */
    static calculateNetExposureForPortfolio(bets) {
        if (bets.length === 0) return 0.0;
        
        // Group bets by market
        const markets = new Map();
        for (const bet of bets) {
            if (!markets.has(bet.market_id)) {
                markets.set(bet.market_id, []);
            }
            markets.get(bet.market_id).push(bet);
        }
        
        let worstCaseLoss = 0.0;
        
        // For each market, calculate all possible outcome combinations
        for (const [marketId, marketBets] of markets) {
            const selections = [...new Set(marketBets.map(b => b.selection_id))];
            const totalCombinations = 1 << selections.length; // 2^selections
            
            console.log(`      ${marketId}: ${selections.length} selections ${JSON.stringify(selections)}`);
            console.log(`    Testing ${totalCombinations} possible market outcome combinations (2^${selections.length} selections)...`);
            
            for (let combination = 0; combination < totalCombinations; combination++) {
                let netPlForCombination = 0.0;
                let tempIndex = combination;
                
                // Generate the current combination
                for (const selection of selections) {
                    const outcomeIndex = tempIndex & 1;
                    const selectionWins = outcomeIndex === 1;
                    tempIndex >>= 1;
                    
                    for (const bet of marketBets) {
                        if (bet.selection_id === selection) {
                            if (selectionWins) {
                                // This selection wins
                                if (bet.side === 'back') {
                                    netPlForCombination += bet.potential_profit;
                                } else {
                                    netPlForCombination -= bet.potential_loss;
                                }
                            } else {
                                // This selection loses
                                if (bet.side === 'back') {
                                    netPlForCombination -= bet.potential_loss;
                                } else {
                                    netPlForCombination += bet.potential_profit;
                                }
                            }
                        }
                    }
                }
                
                // Print first few combinations for debugging
                if (combination < 5) {
                    const combinationStr = selections.map((sel, idx) => {
                        const wins = (combination >> idx) & 1 === 1;
                        return wins ? `${sel} wins` : `${sel} loses`;
                    }).join(', ');
                    console.log(`      Combination ${combination + 1}: ${combinationStr} → Net P&L = £${netPlForCombination.toFixed(2)}`);
                }
                
                // Track the worst case (most negative value)
                if (netPlForCombination < worstCaseLoss) {
                    worstCaseLoss = netPlForCombination;
                }
            }
        }
        
        // Portfolio exposure is the worst case loss (absolute value)
        const exposure = Math.abs(worstCaseLoss);
        console.log(`    Portfolio exposure: £${exposure.toFixed(2)}`);
        
        return exposure;
    }
    
    /**
     * Calculate maximum exposure using brute force approach
     */
    static maxExposureBruteForce(baseMatchedBets, unmatchedBets) {
        const n = unmatchedBets.length;
        const scenarios = [];
        let worstExposure = 0.0;
        
        for (let mask = 0; mask < (1 << n); mask++) {
            const currentPortfolio = [...baseMatchedBets];
            const matchedBetIds = [];
            
            for (let i = 0; i < n; i++) {
                if (mask & (1 << i)) {
                    const matchedBet = { ...unmatchedBets[i] };
                    matchedBet.size_matched = matchedBet.bet_size;
                    currentPortfolio.push(matchedBet);
                    matchedBetIds.push(unmatchedBets[i].bet_id);
                }
            }
            
            const exposure = this.calculateNetExposureForPortfolio(currentPortfolio);
            
            const combinationId = matchedBetIds.length === 0 ? 'None' : matchedBetIds.join('+');
            
            scenarios.push(new Scenario(
                combinationId,
                matchedBetIds,
                exposure,
                currentPortfolio
            ));
            
            if (exposure > worstExposure) {
                worstExposure = exposure;
            }
        }
        
        // Sort scenarios by exposure (descending)
        scenarios.sort((a, b) => b.exposure - a.exposure);
        
        return [worstExposure, scenarios];
    }
    
    /**
     * Calculate individual market exposure for a specific combination of bets
     */
    static calculateIndividualMarketExposureForCombination(bets) {
        if (bets.length === 0) return 0.0;
        
        // Group bets by market
        const markets = new Map();
        for (const bet of bets) {
            if (!markets.has(bet.market_id)) {
                markets.set(bet.market_id, []);
            }
            markets.get(bet.market_id).push(bet);
        }
        
        let totalExposure = 0.0;
        
        for (const [marketId, marketBets] of markets) {
            let worstCaseLoss = 0.0;
            
            // Get all unique selections in this market
            const selections = [...new Set(marketBets.map(b => b.selection_id))];
            
            if (selections.length > 1) {
                // Multi-selection market - test only VALID outcome combinations
                // In a real market, exactly ONE selection wins and the others lose
                for (let winnerIndex = 0; winnerIndex < selections.length; winnerIndex++) {
                    const winningSelection = selections[winnerIndex];
                    let netPlForCombination = 0.0;
                    
                    // Create a map where only the current selection wins, all others lose
                    const selectionOutcomes = new Map();
                    for (const selection of selections) {
                        selectionOutcomes.set(selection, selection === winningSelection);
                    }
                    
                    // Calculate net P&L across ALL bets for this combination
                    for (const bet of marketBets) {
                        const selectionWins = selectionOutcomes.get(bet.selection_id);
                        
                        let betPl;
                        if (selectionWins) {
                            // This selection wins
                            if (bet.side === 'back') {
                                betPl = bet.potential_profit;
                            } else {
                                betPl = -bet.potential_loss;
                            }
                        } else {
                            // This selection loses
                            if (bet.side === 'back') {
                                betPl = -bet.potential_loss;
                            } else {
                                betPl = bet.potential_profit;
                            }
                        }
                        
                        netPlForCombination += betPl;
                    }
                    
                    // Track the worst case (most negative value)
                    if (netPlForCombination < worstCaseLoss) {
                        worstCaseLoss = netPlForCombination;
                    }
                }
            } else {
                // Single selection market - calculate win/lose scenarios
                const selection = selections[0];
                
                // Scenario 1: Selection wins
                let netPlIfSelectionWins = 0.0;
                for (const bet of marketBets) {
                    if (bet.selection_id === selection) {
                        if (bet.side === 'back') {
                            netPlIfSelectionWins += bet.potential_profit;
                        } else {
                            netPlIfSelectionWins -= bet.potential_loss;
                        }
                    }
                }
                
                // Scenario 2: Selection loses
                let netPlIfSelectionLoses = 0.0;
                for (const bet of marketBets) {
                    if (bet.selection_id === selection) {
                        if (bet.side === 'back') {
                            netPlIfSelectionLoses -= bet.potential_loss;
                        } else {
                            netPlIfSelectionLoses += bet.potential_profit;
                        }
                    }
                }
                
                // Track the worst case (most negative value)
                worstCaseLoss = Math.min(netPlIfSelectionWins, netPlIfSelectionLoses);
            }
            
            const marketExposure = Math.abs(worstCaseLoss);
            totalExposure += marketExposure;
            
            console.log(`      ${marketId}: £${marketExposure.toFixed(2)} exposure (${selections.length} selections)`);
        }
        
        return totalExposure;
    }
    
    /**
     * Calculate sum of individual market exposures with combination testing
     */
    static calculateSumOfIndividualMarketExposures(bets) {
        const matchedBets = bets.filter(b => b.size_matched > 0.0);
        const unmatchedBets = bets.filter(b => b.size_matched === 0.0);
        
        console.log('    Calculating sum of individual market exposures:');
        
        // FIRST: Calculate exposure for current state (matched bets only)
        const currentStateExposure = this.calculateIndividualMarketExposureForCombination(matchedBets);
        
        console.log(`      Current state exposure (matched bets only): £${currentStateExposure.toFixed(2)}`);
        
        // SECOND: Test combinations of unmatched bets becoming matched
        if (unmatchedBets.length > 0) {
            const numUnmatched = unmatchedBets.length;
            const totalCombinations = 1 << numUnmatched; // 2^num_unmatched
            
            console.log(`    Testing ${totalCombinations} combinations of unmatched bets for individual market exposure...`);
            
            let maxCombinationExposure = 0.0;
            
            for (let combination = 0; combination < totalCombinations; combination++) {
                const currentBets = [...matchedBets];
                
                // Add unmatched bets based on current combination
                for (let i = 0; i < numUnmatched; i++) {
                    if ((combination >> i) & 1) {
                        // This unmatched bet becomes matched
                        currentBets.push({ ...unmatchedBets[i] });
                    }
                }
                
                // Calculate individual market exposure for this combination
                const combinationExposure = this.calculateIndividualMarketExposureForCombination(currentBets);
                
                console.log(`      Combination ${combination}: £${combinationExposure.toFixed(2)} exposure`);
                
                if (combinationExposure > maxCombinationExposure) {
                    maxCombinationExposure = combinationExposure;
                    console.log(`      Higher exposure found: £${combinationExposure.toFixed(2)} (combination ${combination})`);
                }
            }
            
            // Take the maximum of: current state vs. maximum of all combinations
            const finalExposure = Math.max(currentStateExposure, maxCombinationExposure);
            
            if (maxCombinationExposure > currentStateExposure) {
                console.log(`      Using maximum combination exposure: £${finalExposure.toFixed(2)}`);
            } else {
                console.log(`      Using current state exposure: £${finalExposure.toFixed(2)}`);
            }
            
            console.log(`    Total sum of individual market exposures: £${finalExposure.toFixed(2)}`);
            return finalExposure;
        }
        
        // No unmatched bets, just return current state exposure
        console.log(`    Total sum of individual market exposures: £${currentStateExposure.toFixed(2)}`);
        return currentStateExposure;
    }
}

module.exports = { ExposureCalculator };
