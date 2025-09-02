/**
 * CSV parsing utilities
 */

const fs = require('fs');
const path = require('path');
const { Bet } = require('./models');

class CsvParser {
    
    /**
     * Parse CSV content and return array of Bet objects
     */
    static parseCsvContent(csvContent) {
        const lines = csvContent.trim().split('\n');
        if (lines.length < 2) {
            throw new Error('CSV must have at least header and one data row');
        }
        
        const headers = lines[0].split(',').map(h => h.trim());
        const bets = [];
        
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            
            const values = line.split(',').map(v => v.trim());
            if (values.length !== headers.length) {
                console.warn(`Skipping malformed line ${i + 1}: ${line}`);
                continue;
            }
            
            const row = {};
            headers.forEach((header, index) => {
                row[header] = values[index];
            });
            
            try {
                const bet = Bet.fromCsvRow(row);
                bets.push(bet);
            } catch (error) {
                console.warn(`Error parsing bet on line ${i + 1}: ${error.message}`);
            }
        }
        
        return bets;
    }
    
    /**
     * Read CSV file and return array of Bet objects
     */
    static readCsvFile(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf8');
            return this.parseCsvContent(content);
        } catch (error) {
            throw new Error(`Failed to read CSV file ${filePath}: ${error.message}`);
        }
    }
    
    /**
     * Find all CSV files in a directory
     */
    static findCsvFiles(directory) {
        try {
            const files = fs.readdirSync(directory);
            return files
                .filter(file => file.endsWith('.csv') && !file.endsWith('-result.csv') && !file.endsWith('-error.csv'))
                .map(file => path.join(directory, file))
                .sort();
        } catch (error) {
            throw new Error(`Failed to read directory ${directory}: ${error.message}`);
        }
    }
    
    /**
     * Read expected result from result file
     */
    static readExpectedResult(resultFilePath) {
        try {
            const content = fs.readFileSync(resultFilePath, 'utf8');
            const lines = content.trim().split('\n');
            if (lines.length < 2) return null;
            
            const headers = lines[0].split(',').map(h => h.trim());
            const values = lines[1].split(',').map(v => v.trim());
            
            const maxExposureIndex = headers.findIndex(h => h === 'max_exposure');
            if (maxExposureIndex === -1) return null;
            
            return parseFloat(values[maxExposureIndex]);
        } catch (error) {
            return null;
        }
    }
}

module.exports = { CsvParser };
