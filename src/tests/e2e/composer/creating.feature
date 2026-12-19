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
  Scenario: Making a comic shows the activity card
    When I start making a comic from the article "https://example.com/article"
    Then the composer gives way to an activity card that says "Creating comic", shows the time from 0:00, the note "Stay on this page. Leaving cancels it." and "Cancel generation"
    And no other loading bar or seconds counter shows
    And the card gives way to the new comic when it opens, and shows the error in place when making it fails

  @REQ-375-2
  Scenario: The card takes focus without trapping it, and is announced once
    When I start making a comic from the article "https://example.com/article"
    Then focus is on "Cancel generation" in the card, and Tab can leave the card
    And a screen reader hears "Creating comic. This can take a couple of minutes." once, and not the timer
    And when making it fails, focus is on the card's "Try again"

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
