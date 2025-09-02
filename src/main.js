/**
 * Main application for risk exposure calculation
 */

const fs = require('fs');
const path = require('path');
const { CsvParser } = require('./csv-parser');
const { ExposureCalculator } = require('./exposure-calculator');

class RiskExposureApp {
    
    constructor() {
        this.sampleDir = path.join(__dirname, '..', 'sample');
    }
    
    /**
     * Process a single CSV file
     */
    processCsvFile(csvPath) {
        try {
            console.log(`\nProcessing: ${path.basename(csvPath)}`);
            
            // Read and parse CSV
            const bets = CsvParser.readCsvFile(csvPath);
            if (bets.length === 0) {
                console.log('  No valid bets found');
                return null;
            }
            
            // Separate matched and unmatched bets
            const matchedBets = bets.filter(b => b.size_matched > 0.0);
            const unmatchedBets = bets.filter(b => b.size_matched === 0.0);
            
            console.log(`Found ${matchedBets.length} matched bets and ${unmatchedBets.length} unmatched bets.`);
            
            // Calculate portfolio exposure using brute force
            const [portfolioExposure, allScenarios] = ExposureCalculator.maxExposureBruteForce(matchedBets, unmatchedBets);
            
            // Calculate the true worst exposure using individual market methodology
            const worstExposure = ExposureCalculator.calculateSumOfIndividualMarketExposures(bets);
            
            console.log(`Worst possible exposure (sum of individual markets): £${worstExposure.toFixed(2)}`);
            
            // Check if there's an expected result file
            const resultPath = csvPath.replace('.csv', '-result.csv');
            const expectedResult = CsvParser.readExpectedResult(resultPath);
            
            if (expectedResult !== null) {
                const tolerance = 0.01; // Allow for small floating point differences
                // Use absolute values for comparison since expected result might be P&L (negative) but we calculate absolute exposure
                const expectedAbsolute = Math.abs(expectedResult);
                const isCorrect = Math.abs(worstExposure - expectedAbsolute) < tolerance;
                
                if (isCorrect) {
                    console.log(`✅ ${path.basename(csvPath)} Expected result: ${expectedResult.toFixed(2)} (abs: ${expectedAbsolute.toFixed(2)}) Calculated: ${worstExposure.toFixed(2)}`);
                } else {
                    console.log(`❌ ${path.basename(csvPath)} Expected result: ${expectedResult.toFixed(2)} (abs: ${expectedAbsolute.toFixed(2)}) Calculated: ${worstExposure.toFixed(2)}`);
                    
                    // Write error result
                    this.writeErrorResult(csvPath, worstExposure, expectedResult);
                }
            } else {
                console.log(`📊 ${path.basename(csvPath)} Calculated: ${worstExposure.toFixed(2)} (no expected result)`);
            }
            
            return {
                csvPath,
                bets,
                portfolioExposure,
                worstExposure,
                expectedResult,
                scenarios: allScenarios
            };
            
        } catch (error) {
            console.error(`❌ Error processing ${csvPath}: ${error.message}`);
            return null;
        }
    }
    
    /**
     * Write error result to file
     */
    writeErrorResult(csvPath, calculated, expected) {
        try {
            const errorPath = csvPath.replace('.csv', '-error.csv');
            const expectedAbsolute = Math.abs(expected);
            const content = `max_exposure,expected,expected_absolute,calculated,difference\n${expected.toFixed(2)},${expected.toFixed(2)},${expectedAbsolute.toFixed(2)},${calculated.toFixed(2)},${(calculated - expectedAbsolute).toFixed(2)}`;
            fs.writeFileSync(errorPath, content);
            console.log(`Error result written to: ${path.basename(errorPath)}`);
        } catch (error) {
            console.error(`Failed to write error result: ${error.message}`);
        }
    }
    
    /**
     * Process all CSV files in the sample directory
     */
    async processAllFiles() {
        try {
            // Find all CSV files
            const csvFiles = CsvParser.findCsvFiles(this.sampleDir);
            console.log(`Found ${csvFiles.length} CSV files to process:`);
            console.log('Found CSV files to process:');
            csvFiles.forEach(file => {
                console.log(`  - ${path.basename(file)}`);
            });
            
            const results = [];
            
            // Process each file
            for (const csvFile of csvFiles) {
                const result = this.processCsvFile(csvFile);
                if (result) {
                    results.push(result);
                }
            }
            
            console.log('\n=== ALL FILES PROCESSED ===');
            console.log('Risk exposure calculations completed for all CSV files.');
            
            return results;
            
        } catch (error) {
            console.error(`❌ Error processing files: ${error.message}`);
            return [];
        }
    }
    
    /**
     * Process a specific file (for testing)
     */
    processSpecificFile(filename) {
        const csvPath = path.join(this.sampleDir, filename);
        if (!fs.existsSync(csvPath)) {
            console.error(`File not found: ${csvPath}`);
            return null;
        }
            
        return this.processCsvFile(csvPath);
    }
}

// Main execution
async function main() {
    const app = new RiskExposureApp();
    
    // Check command line arguments
    const args = process.argv.slice(2);
    
    if (args.length > 0) {
        // Process specific file
        const filename = args[0];
        console.log(`Processing specific file: ${filename}`);
        app.processSpecificFile(filename);
    } else {
        // Process all files
        console.log('Processing all CSV files in sample directory...');
        await app.processAllFiles();
    }
}

// Run if called directly
if (require.main === module) {
    main().catch(error => {
        console.error('Fatal error:', error);
        process.exit(1);
    });
}

module.exports = { RiskExposureApp };
