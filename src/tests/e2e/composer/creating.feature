Feature: Creating a comic

  @REQ-372-1
  Scenario: More options has an optional "Instructions for this comic" field with a counter
    When I open the "Create New Comic" page and open "More options"
    Then it has an optional "Instructions for this comic" field, described by "Sent with every generation for this comic. Can't be changed later."
    And it shows "0 of 500", which follows what I type

  @REQ-372-2
  Scenario: Instructions longer than 500 characters are rejected
    When I try to make a comic with 501 characters of instructions
    Then the field says "Shorten the instructions to 500 characters or fewer." and nothing is sent
    When I make a comic with instructions of only spaces
    Then the comic has no instructions
