Feature: Creating a comic

  @REQ-372-1
  Scenario: New comic has an optional "Instructions for this comic" field with a counter
    When I open the "Create New Comic" page
    Then it shows an optional "Instructions for this comic" field, described by "Sent with every generation for this comic. Can't be changed later."
    And it shows "0 of 500", which follows what I type

  @REQ-372-2
  Scenario: Instructions longer than 500 characters are rejected
    When I try to make a comic with 501 characters of instructions
    Then the field says "Shorten the instructions to 500 characters or fewer." and nothing is sent
    When I make a comic with instructions of only spaces
    Then the comic has no instructions

  @REQ-005
  Scenario Outline: I make a comic from an article, a story or both
    When I make a comic from <source>
    Then its comic page opens with a title, characters and panels

    Examples:
      | source                                                |
      | the article "https://example.com/article"             |
      | a story                                               |
      | the article "https://example.com/article" and a story |

  @REQ-762-1
  Scenario: The AI reads the article behind a link
    When I make a comic from the article "https://example.com/article"
    Then its comic page opens with a title, characters and panels made from the article

  @REQ-375-1
  Scenario: Making a comic shows its progress in the dialog's footer
    When I start making a comic from the article "https://example.com/article"
    Then the dialog's footer says "Creating comic", shows the time from 0:00, the note "Stay on this page. Leaving cancels it." and "Cancel generation"
    And what I typed stays in view above it, and can't be changed until it ends
    And no other loading bar or seconds counter shows
    And the new comic opens when it is ready, and the error shows in the footer when making it fails
  @REQ-375-2
  Scenario: The footer takes focus without trapping it, and is announced once
    When I start making a comic from the article "https://example.com/article"
    Then focus is on "Cancel generation" in the footer, and Tab can leave it
    And a screen reader hears "Creating comic. This can take a couple of minutes." once, and not the timer
    And when making it fails, focus is on the footer's "Try again"
  @REQ-943-1
  Scenario: The dialog passes an axe scan while a comic is made
    Given I open New comic on a 1024 by 700 px screen
    When I start making a comic from the article "https://example.com/article" with a long story
    Then the dialog has no accessibility violations

  @REQ-943-2
  Scenario: The keyboard scrolls what I typed while a comic is made
    Given I open New comic on a 1024 by 700 px screen
    When I start making a comic from the article "https://example.com/article" with a long story
    And I press Shift+Tab from "Cancel generation" until focus is on the column named "Your comic's details"
    And I press End
    Then the column has scrolled to "Instructions for this comic"

  @REQ-943-3
  Scenario: The columns are no extra Tab stops when nothing is being made
    Given I open New comic on a 1024 by 700 px screen
    When I press Tab through the dialog
    Then focus never lands on a column itself, only on its fields

  @REQ-375-3
  Scenario: "Cancel generation" stops making the comic
    When I start making a comic from the article "https://example.com/article" and press "Cancel generation"
    Then the card closes, no comic is made, no error shows and the composer keeps what I typed

  @REQ-301-6
  Scenario Outline: Reduced motion stills the card
    Given my system asks for <motion> motion
    When I start making a comic from the article "https://example.com/article"
    Then <check>

    Examples:
      | motion  | check                                                    |
      | full    | the card's timer counts up                               |
      | reduced | nothing in the card moves, and its timer still counts up |

  @REQ-008
  Scenario: Making a comic keeps the comics I already have
    Given I made a comic from the article "https://example.com/article"
    When I load the "Create New Comic" page afresh and make another comic
    Then my library lists both comics
