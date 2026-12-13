Feature: Creating a comic

  @REQ-005
  Scenario Outline: I make a comic from an article, a story or both
    When I make a comic from <source>
    Then its comic page opens with a title, characters and panels

    Examples:
      | source                                                |
      | the article "https://example.com/article"             |
      | a story                                               |
      | the article "https://example.com/article" and a story |

  @REQ-105-1
  Scenario: A comic keeps and shows the story it was made from
    When I make a comic from a story
    And I reload its comic page
    Then its "Source" shows the story and no link
    When I make a comic from the article "https://example.com/article" and a story
    Then its "Source" shows the link and the story

  @REQ-008
  Scenario: Making a comic keeps the comics I already have
    Given I made a comic from the article "https://example.com/article"
    When I load the "Create New Comic" page afresh and make another comic
    Then my library lists both comics

  @REQ-372-1
  Scenario: The form has an optional "Instructions" field with a counter
    When I open the "Create New Comic" page
    Then an optional "Instructions" field sits between the story and "Number of panels"
    And it shows "0 of 500", which follows what I type, like the story's counter

  @REQ-372-2
  Scenario: Instructions longer than 500 characters are rejected
    When I try to make a comic with 501 characters of instructions
    Then the field says "Shorten the instructions to 500 characters or fewer." and nothing is sent
    When I make a comic with instructions of only spaces
    Then the comic has no instructions

  @REQ-372-3
  Scenario: A comic's instructions reach every generation for it
    Given I made a comic with the instructions "Make it funny"
    When I later make a panel image, insert a panel and add a cover
    Then each request carries the comic's instructions, after my global instructions
    And a comic without instructions sends the same requests as before

  @REQ-372-4
  Scenario: Comic settings show the instructions read-only
    When I make a comic with the instructions "Make it funny"
    Then its "Comic settings" show "Instructions" "Make it funny", not as a field I can edit
    And a comic made without instructions shows no "Instructions" there

  @REQ-375-1
  Scenario: Making a comic opens a progress dialog
    When I start making a comic from the article "https://example.com/article"
    Then a "Creating comic…" dialog shows a timer from 0:00, a "Creating comic" progress bar, a note and "Cancel generation"
    And no other loading bar or seconds counter shows
    And the dialog closes when the comic opens, and shows the error when making it fails

  @REQ-375-2
  Scenario: The dialog holds focus and is announced once
    When I start making a comic from the article "https://example.com/article"
    Then Tab stays in the dialog, Escape does nothing and the page behind can't be reached
    And a screen reader hears "Creating comic. This can take a couple of minutes." once, and not the timer
    And with reduced motion the spinner turns slowly
    And when it closes after a failure, focus is back on "Create comic"

  @REQ-375-3
  Scenario: "Cancel generation" stops making the comic
    When I start making a comic from the article "https://example.com/article" and press "Cancel generation"
    Then the dialog closes, no comic is made, no error shows and the form keeps what I typed
